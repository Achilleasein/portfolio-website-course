import { test } from "node:test";
import assert from "node:assert/strict";
import {
  billingEnabled,
  relevantIncidents,
  summarizeChannels,
  summarizeCompare,
  summarizeFunctions,
  summarizeJobs,
  summarizePulls,
  summarizeRuns,
} from "./deploysLogic";

const run = (id: number, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  head_branch: "dev",
  event: "push",
  status: "completed",
  conclusion: "success",
  display_title: "Dashboard: a change\n\nmore text",
  head_sha: "cc45d7c0123456789",
  html_url: `https://github.com/your-github-user/your-repo/actions/runs/${id}`,
  run_started_at: "2026-12-07T12:14:46Z",
  updated_at: "2026-12-07T12:16:00Z",
  secret_field: "never passed on",
  ...extra,
});

test("picks the newest run of each deploy workflow", () => {
  const raw = {
    workflow_runs: [
      run(5, "Dependabot Updates"),
      run(4, "Deploy dev preview", { conclusion: null, status: "in_progress" }),
      run(3, "Deploy dev preview", { conclusion: "failure" }),
      run(2, "Deploy to Firebase Hosting on merge", { head_branch: "main" }),
      { id: "bad", name: 3 },
    ],
  };
  const { latest, recent } = summarizeRuns(raw);
  assert.deepEqual(
    latest.map((r) => [r.workflow, r.id, r.conclusion]),
    [
      ["Deploy to Firebase Hosting on merge", 2, "success"],
      ["Deploy dev preview", 4, null],
    ],
  );
  assert.equal(recent.length, 4);
  assert.equal(latest[0].title, "Dashboard: a change");
  assert.equal(latest[0].sha, "cc45d7c");
  assert.equal("secret_field" in latest[0], false);
  assert.deepEqual(summarizeRuns(null), { latest: [], recent: [] });
});

test("drops links that don't point at GitHub", () => {
  const { latest } = summarizeRuns({ workflow_runs: [run(1, "Deploy dev preview", { html_url: "javascript:alert(1)" })] });
  assert.equal(latest[0].url, null);
});

test("reads the check and rollback steps of a deploy", () => {
  const jobs = (steps: { name: string; conclusion: string }[]) => ({ jobs: [{ steps: [{ name: "Build site", conclusion: "success" }] }, { steps }] });
  assert.deepEqual(summarizeJobs(jobs([{ name: "Check the live site", conclusion: "success" }, { name: "Roll back to the previous version", conclusion: "skipped" }])), {
    checks: "success",
    rolledBack: false,
    failedStep: null,
  });
  assert.deepEqual(summarizeJobs(jobs([{ name: "Check the live site", conclusion: "failure" }, { name: "Roll back to the previous version", conclusion: "success" }])), {
    checks: "failure",
    rolledBack: true,
    failedStep: "Check the live site",
  });
  assert.deepEqual(summarizeJobs(jobs([{ name: "Check the preview", conclusion: "skipped" }])), { checks: null, rolledBack: false, failedStep: null });
  assert.deepEqual(summarizeJobs("junk"), { checks: null, rolledBack: false, failedStep: null });
});

test("lists open pull requests and marks bots", () => {
  const pulls = summarizePulls([
    { number: 56, title: "Release", head: { ref: "dev" }, base: { ref: "main" }, user: { login: "your-github-user", type: "User" }, html_url: "https://github.com/x/y/pull/56" },
    { number: 51, title: "Bump vite", head: { ref: "dependabot/npm" }, base: { ref: "dev" }, user: { login: "dependabot[bot]", type: "Bot" }, draft: false },
    { title: "no number" },
  ]);
  assert.deepEqual(
    pulls.map((p) => [p.number, p.head, p.base, p.bot]),
    [
      [56, "dev", "main", false],
      [51, "dependabot/npm", "dev", true],
    ],
  );
});

test("lists unreleased commits newest first", () => {
  const u = summarizeCompare({
    ahead_by: 2,
    commits: [
      { sha: "bf5de4b999", commit: { message: "Dashboard: only the owner\n\nbody", committer: { date: "2026-12-07T12:00:00Z" } } },
      { sha: "cc45d7c999", commit: { message: "Dashboard: LinkedIn", committer: { date: "2026-12-07T12:10:00Z" } } },
    ],
  });
  assert.equal(u.aheadBy, 2);
  assert.deepEqual(
    u.commits.map((c) => [c.sha, c.message]),
    [
      ["cc45d7c", "Dashboard: LinkedIn"],
      ["bf5de4b", "Dashboard: only the owner"],
    ],
  );
  assert.deepEqual(summarizeCompare({}), { aheadBy: 0, commits: [] });
});

test("summarizes Hosting channels, live first", () => {
  const channels = summarizeChannels({
    channels: [
      {
        name: "sites/your-project-id/channels/dev",
        url: "https://your-project-id--dev-abc123.web.app",
        expireTime: "2027-01-06T12:15:24Z",
        release: { releaseTime: "2026-12-07T12:15:28Z", version: { name: "sites/x/versions/67a5494a" } },
      },
      {
        name: "sites/your-project-id/channels/live",
        url: "https://your-project-id.web.app",
        release: { releaseTime: "2026-12-01T11:14:33Z", version: { name: "sites/x/versions/8aece159" } },
      },
      { name: "sites/x/channels/evil", url: "https://evil.example" },
    ],
  });
  assert.deepEqual(
    channels.map((c) => [c.channel, c.version, c.url]),
    [
      ["live", "8aece159", "https://your-project-id.web.app"],
      ["dev", "67a5494a", "https://your-project-id--dev-abc123.web.app"],
      ["evil", "", null],
    ],
  );
});

test("flags functions outside the cost cap", () => {
  const fns = summarizeFunctions({
    functions: [
      { name: "projects/p/locations/us-central1/functions/recordHit", state: "ACTIVE", buildConfig: { runtime: "nodejs22" }, serviceConfig: { maxInstanceCount: 1, availableMemory: "256Mi" } },
      { name: "projects/p/locations/us-central1/functions/adminStats", state: "FAILED", serviceConfig: { maxInstanceCount: 100, availableMemory: "256Mi" } },
    ],
  });
  assert.deepEqual(
    fns.map((f) => [f.name, f.state, f.withinCap]),
    [
      ["adminStats", "FAILED", false],
      ["recordHit", "ACTIVE", true],
    ],
  );
});

test("reads whether billing is on", () => {
  assert.equal(billingEnabled({ billingEnabled: true }), true);
  assert.equal(billingEnabled({ billingEnabled: false }), false);
  assert.equal(billingEnabled({}), null);
});

test("keeps ongoing and recent incidents on the products the site uses", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  const incident = (id: string, product: string, begin: string, end: string | null) => ({
    id,
    begin,
    end,
    external_desc: `${product} problem`,
    severity: "medium",
    status_impact: "SERVICE_DISRUPTION",
    affected_products: [{ title: product }],
    uri: `incidents/${id}`,
  });
  const list = relevantIncidents(
    [
      incident("a", "Hosting", "2026-12-06T10:00:00Z", null), // ongoing
      incident("b", "Authentication", "2026-12-02T10:00:00Z", "2026-12-02T12:00:00Z"), // ended 5 days ago
      incident("c", "Hosting", "2026-11-20T10:00:00Z", "2026-11-20T12:00:00Z"), // too old
      incident("d", "Crashlytics", "2026-12-06T10:00:00Z", null), // not used by the site
      { ...incident("e", "Hosting", "2026-12-06T09:00:00Z", null), uri: "javascript:alert(1)" },
    ],
    "Firebase",
    now,
  );
  assert.deepEqual(
    list.map((i) => [i.summary, i.end === null, i.url]),
    [
      ["Hosting problem", true, "https://status.firebase.google.com/incidents/a"],
      ["Hosting problem", true, null],
      ["Authentication problem", false, "https://status.firebase.google.com/incidents/b"],
    ],
  );
  assert.deepEqual(relevantIncidents({ not: "a list" }, "Google Cloud", now), []);
});
