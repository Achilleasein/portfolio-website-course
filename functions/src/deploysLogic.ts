// Pure logic for the dashboard's Deploys tab (deploys.ts): turns the raw
// answers of the GitHub, Firebase Hosting, Cloud Functions, Cloud Billing and
// status-page APIs into the small, fixed shapes the dashboard shows. Only the
// fields listed here ever leave the function, whatever the APIs return.
// No Firebase imports, so it is unit-tested directly (deploysLogic.test.ts).

export const REPO = "your-github-user/your-repo";

/** The GitHub workflows that deploy, in the order the dashboard lists them. */
export const DEPLOY_WORKFLOWS = ["Deploy to Firebase Hosting on merge", "Deploy dev preview", "Deploy to Firebase Hosting on PR"];

/** Steps of the deploy workflows that the dashboard reports on. */
export const CHECK_STEPS = ["Check the live site", "Check the preview"];
export const ROLLBACK_STEP = "Roll back to the previous version";

/** Status-page products this site depends on (Firebase and Google Cloud feeds). */
export const WATCHED_PRODUCTS = [
  "Hosting",
  "Authentication",
  "Cloud Storage",
  "Google Cloud Storage",
  "Firebase Platform",
  "Console",
  "Cloud Firestore",
  "Cloud Run",
  "Cloud Functions",
  "Google Cloud Functions",
  "Secret Manager",
  "Cloud Billing",
  "Google Cloud Pub/Sub",
  "Identity and Access Management",
  "Cloud Build",
  "Artifact Registry",
];

/** Incidents that ended longer ago than this aren't shown. */
export const INCIDENT_DAYS = 7;

const MAX_LIST = 20;

// ---- Small helpers ----------------------------------------------------------

type Obj = Record<string, unknown>;

function obj(v: unknown): Obj {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
}

function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

/** A string field, trimmed to a sane length, or null. */
function str(v: unknown, max = 300): string | null {
  return typeof v === "string" && v.length > 0 ? v.slice(0, max) : null;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Only https links to the expected hosts are passed on to the page. */
function link(v: unknown, hosts: string[] | RegExp): string | null {
  const s = str(v, 2048);
  if (!s) return null;
  try {
    const u = new URL(s);
    const hostOk = Array.isArray(hosts) ? hosts.includes(u.hostname) : hosts.test(u.hostname);
    return u.protocol === "https:" && hostOk ? s : null;
  } catch {
    return null;
  }
}

/** The site's Hosting domains: live, and the preview channels. */
const HOSTING_HOST = /^(example\.com|your-project-id(--[a-z0-9-]+)?\.web\.app)$/;

const firstLine = (s: string | null) => (s ? s.split("\n")[0].slice(0, 200) : "");

// ---- GitHub -----------------------------------------------------------------

export interface WorkflowRun {
  id: number;
  workflow: string;
  branch: string;
  event: string;
  status: string; // queued, in_progress, completed…
  conclusion: string | null; // success, failure, cancelled… (null while running)
  title: string;
  sha: string;
  url: string | null;
  startedAt: string | null;
  updatedAt: string | null;
}

function toRun(raw: unknown): WorkflowRun | null {
  const r = obj(raw);
  const id = num(r.id);
  const workflow = str(r.name, 200);
  if (id === null || !workflow) return null;
  return {
    id,
    workflow,
    branch: str(r.head_branch, 200) ?? "",
    event: str(r.event, 50) ?? "",
    status: str(r.status, 50) ?? "",
    conclusion: str(r.conclusion, 50),
    title: firstLine(str(r.display_title, 500)),
    sha: (str(r.head_sha, 64) ?? "").slice(0, 7),
    url: link(r.html_url, ["github.com"]),
    startedAt: str(r.run_started_at, 40) ?? str(r.created_at, 40),
    updatedAt: str(r.updated_at, 40),
  };
}

/**
 * The newest run of each deploy workflow, from GET /repos/{repo}/actions/runs
 * (which lists runs newest first), plus the last few runs of any kind.
 */
export function summarizeRuns(raw: unknown): { latest: WorkflowRun[]; recent: WorkflowRun[] } {
  const runs = arr(obj(raw).workflow_runs).map(toRun).filter((r): r is WorkflowRun => r !== null);
  const latest: WorkflowRun[] = [];
  for (const name of DEPLOY_WORKFLOWS) {
    const run = runs.find((r) => r.workflow === name);
    if (run) latest.push(run);
  }
  return { latest, recent: runs.slice(0, 10) };
}

export interface DeployChecks {
  /** Conclusion of the post-deploy check step, or null if it didn't run. */
  checks: string | null;
  /** Whether the rollback step ran and succeeded. */
  rolledBack: boolean;
  /** The first step that failed, if any. */
  failedStep: string | null;
}

/** What happened inside a deploy run, from GET /actions/runs/{id}/jobs. */
export function summarizeJobs(raw: unknown): DeployChecks {
  const steps = arr(obj(raw).jobs).flatMap((j) => arr(obj(j).steps).map(obj));
  const named = (names: string[]) => steps.find((s) => names.includes(String(s.name)));
  const check = named(CHECK_STEPS);
  const rollback = named([ROLLBACK_STEP]);
  const failed = steps.find((s) => s.conclusion === "failure");
  return {
    checks: check && check.conclusion !== "skipped" ? str(check.conclusion, 50) : null,
    rolledBack: rollback?.conclusion === "success",
    failedStep: failed ? str(failed.name, 200) : null,
  };
}

export interface PullRequest {
  number: number;
  title: string;
  head: string;
  base: string;
  author: string;
  bot: boolean;
  draft: boolean;
  url: string | null;
  createdAt: string | null;
}

/** Open pull requests, from GET /repos/{repo}/pulls?state=open. */
export function summarizePulls(raw: unknown): PullRequest[] {
  return arr(raw)
    .map((p) => {
      const o = obj(p);
      const number = num(o.number);
      if (number === null) return null;
      const user = obj(o.user);
      return {
        number,
        title: firstLine(str(o.title, 500)),
        head: str(obj(o.head).ref, 200) ?? "",
        base: str(obj(o.base).ref, 200) ?? "",
        author: str(user.login, 100) ?? "",
        bot: user.type === "Bot",
        draft: o.draft === true,
        url: link(o.html_url, ["github.com"]),
        createdAt: str(o.created_at, 40),
      };
    })
    .filter((p): p is PullRequest => p !== null)
    .slice(0, MAX_LIST);
}

export interface Unreleased {
  aheadBy: number;
  commits: { sha: string; message: string; date: string | null }[];
}

/** Commits on dev that aren't on main, from GET /repos/{repo}/compare/main...dev. */
export function summarizeCompare(raw: unknown): Unreleased {
  const o = obj(raw);
  const commits = arr(o.commits)
    .map((c) => {
      const co = obj(c);
      const commit = obj(co.commit);
      return {
        sha: (str(co.sha, 64) ?? "").slice(0, 7),
        message: firstLine(str(commit.message, 2000)),
        date: str(obj(commit.committer).date, 40),
      };
    })
    .filter((c) => c.sha.length > 0)
    .reverse() // newest first
    .slice(0, MAX_LIST);
  return { aheadBy: num(o.ahead_by) ?? commits.length, commits };
}

// ---- Firebase Hosting ---------------------------------------------------------

export interface Channel {
  channel: string; // "live", "dev", a PR channel…
  url: string | null;
  releasedAt: string | null;
  expiresAt: string | null;
  version: string;
}

/** Hosting channels and what each one serves, from the Hosting API. */
export function summarizeChannels(raw: unknown): Channel[] {
  const channels = arr(obj(raw).channels)
    .map((c) => {
      const o = obj(c);
      const release = obj(o.release);
      const name = str(o.name, 300);
      if (!name) return null;
      return {
        channel: name.split("/").pop() ?? name,
        url: link(o.url, HOSTING_HOST),
        releasedAt: str(release.releaseTime, 40),
        expiresAt: str(o.expireTime, 40),
        version: (str(obj(release.version).name, 300) ?? "").split("/").pop() ?? "",
      };
    })
    .filter((c): c is Channel => c !== null);
  // live first, then dev, then the rest
  const rank = (c: Channel) => (c.channel === "live" ? 0 : c.channel === "dev" ? 1 : 2);
  return channels.sort((a, b) => rank(a) - rank(b)).slice(0, MAX_LIST);
}

// ---- Cloud Functions ----------------------------------------------------------

export interface FunctionInfo {
  name: string;
  state: string;
  updatedAt: string | null;
  runtime: string;
  maxInstances: number | null;
  memory: string;
  /** False when the function is outside the cost cap (docs/SETUP.md "Cost limits"). */
  withinCap: boolean;
}

/** The project's functions, from the Cloud Functions v2 API. */
export function summarizeFunctions(raw: unknown): FunctionInfo[] {
  return arr(obj(raw).functions)
    .map((f) => {
      const o = obj(f);
      const service = obj(o.serviceConfig);
      const name = str(o.name, 300);
      if (!name) return null;
      const maxInstances = num(service.maxInstanceCount);
      const memory = str(service.availableMemory, 20) ?? "";
      return {
        name: name.split("/").pop() ?? name,
        state: str(o.state, 50) ?? "UNKNOWN",
        updatedAt: str(o.updateTime, 40),
        runtime: str(obj(o.buildConfig).runtime, 50) ?? "",
        maxInstances,
        memory,
        withinCap: maxInstances === 1 && (memory === "256Mi" || memory === "256M"),
      };
    })
    .filter((f): f is FunctionInfo => f !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ---- Cloud Billing ------------------------------------------------------------

/** Whether billing is linked; false means the kill switch (capBilling) fired. */
export function billingEnabled(raw: unknown): boolean | null {
  const v = obj(raw).billingEnabled;
  return typeof v === "boolean" ? v : null;
}

// ---- Status pages -------------------------------------------------------------

export interface Incident {
  source: "Firebase" | "Google Cloud";
  products: string[];
  summary: string;
  severity: string;
  impact: string;
  begin: string | null;
  end: string | null; // null while it's still going on
  url: string | null;
}

/**
 * Incidents on the products the site uses that are still going on, or ended
 * in the last INCIDENT_DAYS days, newest first. Both status pages publish the
 * same incidents.json format.
 */
export function relevantIncidents(raw: unknown, source: Incident["source"], now: Date): Incident[] {
  const base = source === "Firebase" ? "https://status.firebase.google.com/" : "https://status.cloud.google.com/";
  const cutoff = now.getTime() - INCIDENT_DAYS * 24 * 60 * 60 * 1000;
  return arr(raw)
    .map((i) => {
      const o = obj(i);
      const products = arr(o.affected_products)
        .map((p) => str(obj(p).title, 100))
        .filter((t): t is string => t !== null && WATCHED_PRODUCTS.includes(t));
      const end = str(o.end, 40);
      const uri = str(o.uri, 200);
      return {
        source,
        products,
        summary: firstLine(str(o.external_desc, 1000)),
        severity: str(o.severity, 20) ?? "",
        impact: str(o.status_impact, 50) ?? "",
        begin: str(o.begin, 40),
        end,
        url: uri && /^[A-Za-z0-9/_-]+$/.test(uri) ? base + uri : null,
      };
    })
    .filter((i) => i.products.length > 0 && (i.end === null || Date.parse(i.end) >= cutoff))
    .sort((a, b) => (b.begin ?? "").localeCompare(a.begin ?? ""))
    .slice(0, MAX_LIST);
}
