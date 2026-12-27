// The dashboard's Deploys tab: GitHub workflow runs, unreleased work, open
// pull requests, Firebase Hosting, Cloud Functions, billing and the status
// pages, all from GET /api/admin/deploys (functions/src/deploys.ts, owner
// only). The GitHub token stays on the server.
import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { adminFetch } from './session';

type Section<T> = { ok: true; data: T } | { ok: false; error: string };

interface Run {
  id: number;
  workflow: string;
  branch: string;
  status: string;
  conclusion: string | null;
  title: string;
  sha: string;
  url: string | null;
  startedAt: string | null;
  checks?: string | null;
  rolledBack?: boolean;
  failedStep?: string | null;
}

interface Pull {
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

interface Channel {
  channel: string;
  url: string | null;
  releasedAt: string | null;
  expiresAt: string | null;
  version: string;
}

interface Fn {
  name: string;
  state: string;
  updatedAt: string | null;
  runtime: string;
  maxInstances: number | null;
  memory: string;
  withinCap: boolean;
}

interface Incident {
  source: string;
  products: string[];
  summary: string;
  severity: string;
  begin: string | null;
  end: string | null;
  url: string | null;
}

interface Report {
  fetchedAt: string;
  runs: Section<{ latest: Run[]; recent: Run[] }>;
  pulls: Section<Pull[]>;
  unreleased: Section<{ aheadBy: number; commits: { sha: string; message: string; date: string | null }[] }>;
  hosting: Section<Channel[]>;
  functions: Section<Fn[]>;
  billing: Section<boolean | null>;
  firebaseStatus: Section<Incident[]>;
  cloudStatus: Section<Incident[]>;
}

type Load = { kind: 'loading' } | { kind: 'ready'; report: Report } | { kind: 'error'; text: string };

const WORKFLOW_LABELS: Record<string, string> = {
  'Deploy to Firebase Hosting on merge': 'Live deploy',
  'Deploy dev preview': 'Dev preview',
  'Deploy to Firebase Hosting on PR': 'PR preview',
};

const DAY_MS = 24 * 60 * 60 * 1000;

function ago(iso: string | null, now: number): string {
  if (!iso) return '–';
  const ms = now - Date.parse(iso);
  if (!Number.isFinite(ms)) return '–';
  const min = Math.round(ms / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

function when(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

type Tone = 'good' | 'bad' | 'warn' | 'muted';

const Badge: React.FC<{ tone: Tone; children: React.ReactNode }> = ({ tone, children }) => (
  <span className={`db-badge db-badge-${tone}`}>{children}</span>
);

function runBadge(r: Run) {
  if (r.status !== 'completed') return <Badge tone="warn">Running</Badge>;
  if (r.conclusion === 'success') return <Badge tone="good">Passed</Badge>;
  if (r.conclusion === 'failure') return <Badge tone="bad">Failed</Badge>;
  return <Badge tone="muted">{r.conclusion ?? 'Unknown'}</Badge>;
}

function checksBadge(r: Run) {
  if (r.rolledBack) return <Badge tone="bad">Rolled back</Badge>;
  if (r.checks === 'success') return <Badge tone="good">Passed</Badge>;
  if (r.checks === 'failure') return <Badge tone="bad">Failed</Badge>;
  return <span className="db-muted">–</span>;
}

/** A link to GitHub or a status page, which opens in a new tab. */
const Ext: React.FC<{ href: string | null; children: React.ReactNode }> = ({ href, children }) =>
  href ? (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  ) : (
    <>{children}</>
  );

const SectionError: React.FC<{ section: { ok: false; error: string } }> = ({ section }) => (
  <p className="form-error">{section.error}</p>
);

const DeploysPanel: React.FC<{ user: User }> = ({ user }) => {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  const fetchReport = useCallback(async () => {
    setLoad({ kind: 'loading' });
    try {
      const res = await adminFetch(user, '/api/admin/deploys');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const report = (await res.json()) as Partial<Report>;
      // An older adminStats without the Deploys API answers with other data.
      if (typeof report.fetchedAt !== 'string' || !report.runs || !report.hosting) throw new Error('unexpected answer');
      setLoad({ kind: 'ready', report: report as Report });
    } catch {
      setLoad({ kind: 'error', text: "The deploy status couldn't be loaded. Please try again." });
    }
  }, [user]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  if (load.kind === 'loading') return <p className="db-muted" role="status">Loading the deploy status…</p>;
  if (load.kind === 'error')
    return (
      <section className="card db-card">
        <p className="form-error" role="alert">{load.text}</p>
        <button type="button" className="db-link-button" onClick={fetchReport}>Try again</button>
      </section>
    );

  const r = load.report;
  const now = Date.parse(r.fetchedAt) || Date.now();
  const channels = r.hosting.ok ? r.hosting.data : [];
  const live = channels.find((c) => c.channel === 'live');
  const dev = channels.find((c) => c.channel === 'dev');
  const devDaysLeft = dev?.expiresAt ? Math.floor((Date.parse(dev.expiresAt) - now) / DAY_MS) : null;
  const runs = r.runs.ok ? r.runs.data.latest : [];
  const liveRun = runs.find((x) => x.workflow === 'Deploy to Firebase Hosting on merge');
  const incidents = [...(r.firebaseStatus.ok ? r.firebaseStatus.data : []), ...(r.cloudStatus.ok ? r.cloudStatus.data : [])];
  const ongoing = incidents.filter((i) => i.end === null);
  const statusFailed = !r.firebaseStatus.ok || !r.cloudStatus.ok;

  return (
    <>
      <section className="db-tiles" aria-label="Deploy status">
        <div className="card db-tile">
          <span className="db-tile-label">Live site</span>
          <span className="db-tile-value db-tile-value-sm">{live ? ago(live.releasedAt, now) : '–'}</span>
          <span className="db-tile-sub">
            {liveRun ? <>Last live deploy: {runBadge(liveRun)}</> : r.hosting.ok ? 'released' : 'Hosting couldn\'t be read'}
          </span>
        </div>
        <div className="card db-tile">
          <span className="db-tile-label">Dev preview</span>
          <span className="db-tile-value db-tile-value-sm">{dev ? ago(dev.releasedAt, now) : '–'}</span>
          <span className="db-tile-sub">
            {devDaysLeft === null ? '' : devDaysLeft < 7 ? <Badge tone="warn">Expires in {devDaysLeft} days</Badge> : `expires in ${devDaysLeft} days`}
          </span>
        </div>
        <div className="card db-tile">
          <span className="db-tile-label">Billing</span>
          <span className="db-tile-value db-tile-value-sm">
            {!r.billing.ok || r.billing.data === null ? '–' : r.billing.data ? 'On' : 'Off'}
          </span>
          <span className="db-tile-sub">
            {r.billing.ok && r.billing.data === false ? <Badge tone="bad">Kill switch fired: functions are stopped</Badge> : r.billing.ok ? 'the kill switch hasn\'t fired' : "couldn't be read"}
          </span>
        </div>
        <div className="card db-tile">
          <span className="db-tile-label">Service status</span>
          <span className="db-tile-value db-tile-value-sm">{ongoing.length === 0 ? 'OK' : `${ongoing.length} ongoing`}</span>
          <span className="db-tile-sub">
            {ongoing.length > 0 ? <Badge tone="warn">Incident on a service the site uses</Badge> : statusFailed ? 'a status page couldn\'t be read' : 'Firebase and Google Cloud'}
          </span>
        </div>
      </section>

      <section className="card db-card">
        <div className="db-card-head">
          <h2>Deploy workflows</h2>
          <span className="db-muted">
            Updated {when(r.fetchedAt)}{' '}
            <button type="button" className="db-link-button" onClick={fetchReport}>Refresh</button>
          </span>
        </div>
        {!r.runs.ok ? (
          <SectionError section={r.runs} />
        ) : runs.length === 0 ? (
          <p className="db-muted">No deploy runs yet.</p>
        ) : (
          <div className="db-scroll" role="region" aria-label="Deploy workflows" tabIndex={0}>
            <table className="db-table">
              <thead>
                <tr>
                  <th scope="col">Workflow</th>
                  <th scope="col">Result</th>
                  <th scope="col">Site checks</th>
                  <th scope="col">Commit</th>
                  <th scope="col">Started</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((x) => (
                  <tr key={x.id}>
                    <td className="db-nowrap">
                      <Ext href={x.url}>{WORKFLOW_LABELS[x.workflow] ?? x.workflow}</Ext>
                      <span className="db-sub-line">{x.branch}</span>
                    </td>
                    <td>
                      {runBadge(x)}
                      {x.failedStep && <span className="db-sub-line">at “{x.failedStep}”</span>}
                    </td>
                    <td>{checksBadge(x)}</td>
                    <td className="db-commit">
                      <code>{x.sha}</code> {x.title}
                    </td>
                    <td className="db-nowrap" title={when(x.startedAt)}>{ago(x.startedAt, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="db-grid">
        <section className="card db-card">
          <h2>Waiting for release</h2>
          {!r.unreleased.ok ? (
            <SectionError section={r.unreleased} />
          ) : r.unreleased.data.aheadBy === 0 ? (
            <p className="db-muted">dev and main are the same. Nothing waiting.</p>
          ) : (
            <>
              <p className="db-muted">
                {r.unreleased.data.aheadBy} commit{r.unreleased.data.aheadBy === 1 ? '' : 's'} on dev that aren't live yet:
              </p>
              <ul className="db-list">
                {r.unreleased.data.commits.map((c) => (
                  <li key={c.sha}>
                    <code>{c.sha}</code> {c.message}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="card db-card">
          <h2>Open pull requests</h2>
          {!r.pulls.ok ? (
            <SectionError section={r.pulls} />
          ) : r.pulls.data.length === 0 ? (
            <p className="db-muted">None open.</p>
          ) : (
            <ul className="db-list">
              {r.pulls.data.map((p) => (
                <li key={p.number}>
                  <Ext href={p.url}>#{p.number}</Ext> {p.title}{' '}
                  {p.bot && <Badge tone="muted">Dependabot</Badge>} {p.draft && <Badge tone="muted">Draft</Badge>}
                  <span className="db-sub-line">
                    {p.head} → {p.base}, opened {ago(p.createdAt, now)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card db-card">
        <h2>Functions</h2>
        {!r.functions.ok ? (
          <SectionError section={r.functions} />
        ) : (
          <div className="db-scroll" role="region" aria-label="Functions" tabIndex={0}>
            <table className="db-table">
              <thead>
                <tr>
                  <th scope="col">Function</th>
                  <th scope="col">State</th>
                  <th scope="col">Cost cap</th>
                  <th scope="col">Runtime</th>
                  <th scope="col">Deployed</th>
                </tr>
              </thead>
              <tbody>
                {r.functions.data.map((f) => (
                  <tr key={f.name}>
                    <td>{f.name}</td>
                    <td>{f.state === 'ACTIVE' ? <Badge tone="good">Active</Badge> : <Badge tone="bad">{f.state}</Badge>}</td>
                    <td>
                      {f.withinCap ? (
                        <Badge tone="good">OK</Badge>
                      ) : (
                        <Badge tone="bad">
                          {f.maxInstances ?? '?'} instances, {f.memory || '?'}
                        </Badge>
                      )}
                    </td>
                    <td>{f.runtime}</td>
                    <td className="db-nowrap" title={when(f.updatedAt)}>{ago(f.updatedAt, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card db-card">
        <h2>Firebase and Google Cloud incidents</h2>
        {!r.firebaseStatus.ok && <SectionError section={r.firebaseStatus} />}
        {!r.cloudStatus.ok && <SectionError section={r.cloudStatus} />}
        {incidents.length === 0 ? (
          <p className="db-muted">None in the last 7 days on the services the site uses.</p>
        ) : (
          <ul className="db-list">
            {incidents.map((i, n) => (
              <li key={`${i.url ?? n}`}>
                {i.end === null ? <Badge tone="warn">Ongoing</Badge> : <Badge tone="muted">Resolved</Badge>}{' '}
                <Ext href={i.url}>{i.products.join(', ')}</Ext>: {i.summary}
                <span className="db-sub-line">
                  {i.source}, {i.severity} severity, from {when(i.begin)}
                  {i.end ? ` to ${when(i.end)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
};

export default DeploysPanel;
