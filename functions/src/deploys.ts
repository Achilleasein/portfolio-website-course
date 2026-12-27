// GET /api/admin/deploys: the dashboard's Deploys tab (owner only; the
// owner check is in adminStats, stats.ts).
//
// Collects, in parallel:
//   - GitHub (private repo, so it needs GITHUB_DASHBOARD_TOKEN, a read-only
//     fine-grained token for this one repo): the latest deploy workflow runs,
//     their check and rollback steps, open pull requests, and the commits on
//     dev that aren't on main yet;
//   - Firebase Hosting channels, Cloud Functions and Cloud Billing, read with
//     the function's own service account (no token);
//   - the public Firebase and Google Cloud status pages (no token).
//
// Each source succeeds or fails on its own, so one broken API doesn't blank
// the tab. Results are cached for a minute.
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";
import {
  REPO,
  billingEnabled,
  relevantIncidents,
  summarizeChannels,
  summarizeCompare,
  summarizeFunctions,
  summarizeJobs,
  summarizePulls,
  summarizeRuns,
} from "./deploysLogic";

export const githubToken = defineSecret("GITHUB_DASHBOARD_TOKEN");

const PROJECT = "your-project-id";
const REGION = "us-central1";
const TIMEOUT_MS = 8000;
const CACHE_MS = 60 * 1000;

class HttpError extends Error {}

type Section<T> = { ok: true; data: T } | { ok: false; error: string };

async function section<T>(name: string, work: () => Promise<T>): Promise<Section<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (err) {
    logger.warn(`deploys: ${name} failed`, { error: String(err) });
    return { ok: false, error: err instanceof HttpError ? err.message : "Couldn't be loaded." };
  }
}

async function getJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new HttpError(`${new URL(url).hostname} answered HTTP ${res.status}.`);
  return res.json();
}

// ---- GitHub -------------------------------------------------------------------

function github(path: string): Promise<unknown> {
  const token = githubToken.value();
  if (!token) throw new HttpError("GITHUB_DASHBOARD_TOKEN isn't set.");
  return getJson(`https://api.github.com/repos/${REPO}/${path}`, {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "portfolio-dashboard",
  });
}

async function workflows() {
  const { latest, recent } = summarizeRuns(await github("actions/runs?per_page=50"));
  // What happened inside each latest deploy: checks passed, rollback ran.
  const withChecks = await Promise.all(
    latest.map(async (run) => {
      try {
        return { ...run, ...summarizeJobs(await github(`actions/runs/${run.id}/jobs`)) };
      } catch {
        return { ...run, checks: null, rolledBack: false, failedStep: null };
      }
    }),
  );
  return { latest: withChecks, recent };
}

// ---- Google Cloud (the function's own service account) -------------------------

async function googleToken(): Promise<string> {
  // The emulator has no metadata server: local testing passes a short-lived
  // token (gcloud auth print-access-token) in functions/.env.local.
  if (process.env.FUNCTIONS_EMULATOR === "true" && process.env.DEV_GOOGLE_ACCESS_TOKEN) return process.env.DEV_GOOGLE_ACCESS_TOKEN;
  const res = await fetch("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token", {
    headers: { "Metadata-Flavor": "Google" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new HttpError(`The metadata server answered HTTP ${res.status}.`);
  return ((await res.json()) as { access_token: string }).access_token;
}

async function google(url: string): Promise<unknown> {
  // The quota project is needed when the token is a person's (local testing).
  return getJson(url, { Authorization: `Bearer ${await googleToken()}`, "X-Goog-User-Project": PROJECT });
}

// ---- All together ---------------------------------------------------------------

let cached: { at: number; body: unknown } | undefined;

export async function deploysReport(now = new Date()): Promise<unknown> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.body;
  const [runs, pulls, unreleased, hosting, functions, billing, firebaseStatus, cloudStatus] = await Promise.all([
    section("workflows", workflows),
    section("pulls", async () => summarizePulls(await github("pulls?state=open&per_page=20"))),
    section("unreleased", async () => summarizeCompare(await github("compare/main...dev"))),
    section("hosting", async () => summarizeChannels(await google(`https://firebasehosting.googleapis.com/v1beta1/sites/${PROJECT}/channels`))),
    section("functions", async () =>
      summarizeFunctions(await google(`https://cloudfunctions.googleapis.com/v2/projects/${PROJECT}/locations/${REGION}/functions`)),
    ),
    section("billing", async () => billingEnabled(await google(`https://cloudbilling.googleapis.com/v1/projects/${PROJECT}/billingInfo`))),
    section("firebase status", async () => relevantIncidents(await getJson("https://status.firebase.google.com/incidents.json"), "Firebase", now)),
    section("cloud status", async () => relevantIncidents(await getJson("https://status.cloud.google.com/incidents.json"), "Google Cloud", now)),
  ]);
  const body = { fetchedAt: now.toISOString(), runs, pulls, unreleased, hosting, functions, billing, firebaseStatus, cloudStatus };
  cached = { at: Date.now(), body };
  return body;
}
