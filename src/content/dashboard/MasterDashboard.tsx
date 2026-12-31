// /dashboard: private usage dashboard.
//
// Anyone can open the page, but it shows nothing until you sign in with
// Google, and the data only comes from GET /api/admin/stats, which checks on
// the server that the signed-in account is the site owner's (stats.ts).
//
// Other Google accounts can't sign in at all: sign-up is turned off in
// Firebase Auth, so only the owner's existing account works. If another
// account ever gets through, the page deletes it and signs it out at once.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { GoogleAuthProvider, onIdTokenChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import { auth } from './firebaseClient';
import { MAX_SESSION_HOURS, adminFetch, expireSession, sessionTimeLeft, takeExpired } from './session';
import DailyViewsChart, { type DayPoint } from './DailyViewsChart';
import Markdown from './Markdown';
import DeploysPanel from './DeploysPanel';
import TypingHeader from 'components/TypingHeader';
import { usePageTitle } from 'usePageTitle';
import { isOptedOut, setOptedOut } from '../../analytics';
import 'styles/landing_page.css';
import 'styles/articles.css'; // code blocks, inline code and copy buttons in the Handbook
import 'styles/dashboard.css';

interface DayStats {
  date: string;
  views?: number;
  pages?: Record<string, number>;
  referrers?: Record<string, number>;
  linkedinPages?: Record<string, number>;
  devices?: Record<string, number>;
  cvDownloads?: number;
  contactMessages?: number;
}

/** Tables the server adds. The page's code is public, so it doesn't name them. */
interface ExtraTable {
  title: string;
  label: string;
  unit: string;
  empty: string;
  rows: [string, number][];
}

type Load =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; stats: DayStats[]; from: string; extra: ExtraTable[] }
  | { kind: 'error'; text: string };

const RANGES = [7, 30, 90];

/** The only account that can use the dashboard. The server checks it too. */
const OWNER_EMAIL = 'owner@example.com';
const LINKEDIN = 'linkedin.com';
const NOT_OWNER = "Only the site owner's Google account can sign in here.";
const EXPIRED = `You were signed out: a sign-in lasts ${MAX_SESSION_HOURS} hours. Please sign in again.`;

type View = 'stats' | 'deploys' | 'handbook';

type Doc = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ready'; text: string } | { kind: 'error'; text: string };

const fmt = (n: number) => n.toLocaleString('en-GB');

/** Every day of the range, with zero for days without a document. */
function fillDays(from: string, days: number, stats: DayStats[]): DayStats[] {
  const byDate = new Map(stats.map((s) => [s.date, s]));
  const out: DayStats[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  for (let i = 0; i < days; i++) {
    const key = d.toISOString().slice(0, 10);
    out.push(byDate.get(key) ?? { date: key });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function sumMaps(stats: DayStats[], field: 'pages' | 'referrers' | 'linkedinPages' | 'devices') {
  const total = new Map<string, number>();
  for (const s of stats) for (const [k, v] of Object.entries(s[field] ?? {})) total.set(k, (total.get(k) ?? 0) + v);
  return [...total.entries()].sort((a, b) => b[1] - a[1]);
}

/** A ranked table with a thin bar showing each row's share. */
const RankTable: React.FC<{ title: string; rows: [string, number][]; empty: string; label: string; unit?: string }> = ({ title, rows, empty, label, unit = 'Views' }) => {
  const total = rows.reduce((n, [, v]) => n + v, 0);
  return (
    <section className="card db-card">
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p className="db-muted">{empty}</p>
      ) : (
        <table className="db-table">
          <thead>
            <tr>
              <th scope="col">{label}</th>
              <th scope="col" className="db-num">{unit}</th>
              <th scope="col" className="db-num">Share</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 15).map(([k, v]) => (
              <tr key={k}>
                <td>
                  <span className="db-row-label">{k}</span>
                  <span className="db-meter" aria-hidden="true">
                    <span style={{ width: `${(v / rows[0][1]) * 100}%` }} />
                  </span>
                </td>
                <td className="db-num">{fmt(v)}</td>
                <td className="db-num">{Math.round((v / total) * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
};

const MasterDashboard: React.FC = () => {
  usePageTitle('Dashboard');
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = still checking
  const [days, setDays] = useState(30);
  const [load, setLoad] = useState<Load>({ kind: 'idle' });
  const [showTable, setShowTable] = useState(false);
  const [optedOut, setOptedOutState] = useState(isOptedOut);
  const [view, setView] = useState<View>('stats');
  const [doc, setDoc] = useState<Doc>({ kind: 'idle' });
  const [signInError, setSignInError] = useState('');

  // Keep search engines away even if they ignore the X-Robots-Tag header.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onIdTokenChanged(auth, async (u) => {
      clearTimeout(timer);
      if (u && u.email?.toLowerCase() !== OWNER_EMAIL) {
        // Not the owner: remove the account so it doesn't stay in Firebase
        // Auth. Either way the next change (signed out) shows the sign-in.
        setSignInError(NOT_OWNER);
        try {
          await u.delete();
        } catch {
          await signOut(auth).catch(() => {});
        }
        return;
      }
      if (u) {
        // Sign out when the 12 hours are over (the server refuses then too).
        const left = await sessionTimeLeft(u).catch(() => null);
        if (auth.currentUser !== u) return; // signed out meanwhile
        if (left !== null && left <= 0) {
          await expireSession();
          return;
        }
        clearTimeout(timer);
        if (left !== null) timer = setTimeout(expireSession, left);
      } else if (takeExpired()) {
        setSignInError(EXPIRED);
      }
      setUser(u);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  const fetchStats = useCallback(async (u: User, range: number) => {
    setLoad({ kind: 'loading' });
    try {
      const res = await adminFetch(u, `/api/admin/stats?days=${range}`);
      if (res.status === 403) {
        setLoad({ kind: 'error', text: `${u.email ?? 'This account'} isn't allowed to see this dashboard.` });
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { stats: DayStats[]; from: string; extra?: ExtraTable[] };
      setLoad({ kind: 'ready', stats: data.stats, from: data.from, extra: data.extra ?? [] });
    } catch {
      setLoad({ kind: 'error', text: "The stats couldn't be loaded. Please try again." });
    }
  }, []);

  useEffect(() => {
    if (user) fetchStats(user, days);
    else setLoad({ kind: 'idle' });
  }, [user, days, fetchStats]);

  // The handbook comes from the server (owner only), never from the bundle.
  useEffect(() => {
    // Only from 'idle'. Loading again on 'error' would repeat for as long as
    // the page is open: that sent thousands of requests in one afternoon.
    if (!user || view !== 'handbook' || doc.kind !== 'idle') return;
    setDoc({ kind: 'loading' });
    (async () => {
      try {
        const res = await adminFetch(user, '/api/admin/docs');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setDoc({ kind: 'ready', text: await res.text() });
      } catch {
        setDoc({ kind: 'error', text: "The handbook couldn't be loaded. Please try again." });
      }
    })();
  }, [user, view, doc.kind]);

  const signIn = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account', login_hint: OWNER_EMAIL });
    setSignInError('');
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err as { code?: string }).code;
      // Popups blocked (common on phones): sign in on this tab instead.
      if (code === 'auth/popup-blocked') await signInWithRedirect(auth, provider);
      // Sign-up is turned off, so any account but the owner's is refused here.
      else if (code === 'auth/admin-restricted-operation' || code === 'auth/user-disabled') setSignInError(NOT_OWNER);
      else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setSignInError('Signing in failed. Please try again.');
      }
    }
  };

  const filled = useMemo(
    () => (load.kind === 'ready' ? fillDays(load.from, days, load.stats) : []),
    [load, days],
  );
  const totals = useMemo(
    () => ({
      views: filled.reduce((n, s) => n + (s.views ?? 0), 0),
      cv: filled.reduce((n, s) => n + (s.cvDownloads ?? 0), 0),
      contact: filled.reduce((n, s) => n + (s.contactMessages ?? 0), 0),
      linkedin: filled.reduce((n, s) => n + (s.referrers?.[LINKEDIN] ?? 0), 0),
      external: filled.reduce((n, s) => n + Object.values(s.referrers ?? {}).reduce((a, b) => a + b, 0), 0),
    }),
    [filled],
  );
  const chartData: DayPoint[] = filled.map((s) => ({ date: s.date, views: s.views ?? 0 }));

  return (
    <>
      <TypingHeader text="Dashboard" />
      <div className="page-main db">
        {user === undefined ? (
          <section className="card">
            <p className="db-muted" role="status">Checking sign-in…</p>
          </section>
        ) : !user ? (
          <section className="card db-signin">
            <h2>Private</h2>
            <p>This page is only for the site owner.</p>
            <button type="button" className="primary-button" onClick={signIn}>
              Sign in with Google
            </button>
            {signInError && <p className="form-error" role="alert">{signInError}</p>}
          </section>
        ) : (
          <>
            <div className="db-toolbar">
              <div className="db-ranges" role="group" aria-label="View">
                <button type="button" className="db-range" aria-pressed={view === 'stats'} onClick={() => setView('stats')}>
                  Stats
                </button>
                <button type="button" className="db-range" aria-pressed={view === 'deploys'} onClick={() => setView('deploys')}>
                  Deploys
                </button>
                <button type="button" className="db-range" aria-pressed={view === 'handbook'} onClick={() => setView('handbook')}>
                  Handbook
                </button>
              </div>
              {view === 'stats' && (
              <div className="db-ranges" role="group" aria-label="Date range">
                {RANGES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className="db-range"
                    aria-pressed={days === r}
                    onClick={() => setDays(r)}
                  >
                    {r} days
                  </button>
                ))}
              </div>
              )}
              <span className="db-user">
                {user.email}{' '}
                <button type="button" className="db-link-button" onClick={() => signOut(auth)}>
                  Sign out
                </button>
              </span>
            </div>

            {view === 'deploys' && <DeploysPanel user={user} />}

            {view === 'handbook' && (
              <article className="card card-static article-page db-handbook">
                {doc.kind === 'ready' ? (
                  <Markdown text={doc.text} />
                ) : doc.kind === 'error' ? (
                  <>
                    <p className="form-error" role="alert">{doc.text}</p>
                    <button type="button" className="db-link-button" onClick={() => setDoc({ kind: 'idle' })}>Try again</button>
                  </>
                ) : (
                  <p className="db-muted" role="status">Loading the handbook…</p>
                )}
              </article>
            )}

            {view === 'stats' && load.kind === 'loading' && <p className="db-muted" role="status">Loading…</p>}
            {view === 'stats' && load.kind === 'error' && <p className="form-error" role="alert">{load.text}</p>}

            {view === 'stats' && load.kind === 'ready' && (
              <>
                <section className="db-tiles" aria-label={`Totals for the last ${days} days`}>
                  <div className="card db-tile db-tile-hero">
                    <span className="db-tile-label">Page views</span>
                    <span className="db-tile-value">{fmt(totals.views)}</span>
                    <span className="db-tile-sub">last {days} days</span>
                  </div>
                  <div className="card db-tile">
                    <span className="db-tile-label">Visits from LinkedIn</span>
                    <span className="db-tile-value">{fmt(totals.linkedin)}</span>
                    <span className="db-tile-sub">
                      {totals.external > 0
                        ? `${Math.round((totals.linkedin / totals.external) * 100)}% of visits from other sites`
                        : 'no visits from other sites yet'}
                    </span>
                  </div>
                  <div className="card db-tile">
                    <span className="db-tile-label">CV downloads</span>
                    <span className="db-tile-value">{fmt(totals.cv)}</span>
                  </div>
                  <div className="card db-tile">
                    <span className="db-tile-label">Contact messages</span>
                    <span className="db-tile-value">{fmt(totals.contact)}</span>
                  </div>
                </section>

                <section className="card db-card">
                  <div className="db-card-head">
                    <h2>Page views per day</h2>
                    <button type="button" className="db-link-button" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>
                      {showTable ? 'Hide table' : 'Show as table'}
                    </button>
                  </div>
                  <DailyViewsChart data={chartData} />
                  {showTable && (
                    <div className="db-scroll" role="region" aria-label="Page views per day, as a table" tabIndex={0}>
                    <table className="db-table db-table-days">
                      <thead>
                        <tr>
                          <th scope="col">Day (UTC)</th>
                          <th scope="col" className="db-num">Views</th>
                          <th scope="col" className="db-num">From LinkedIn</th>
                          <th scope="col" className="db-num">CV downloads</th>
                          <th scope="col" className="db-num">Messages</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...filled].reverse().map((s) => (
                          <tr key={s.date}>
                            <td>{s.date}</td>
                            <td className="db-num">{fmt(s.views ?? 0)}</td>
                            <td className="db-num">{fmt(s.referrers?.[LINKEDIN] ?? 0)}</td>
                            <td className="db-num">{fmt(s.cvDownloads ?? 0)}</td>
                            <td className="db-num">{fmt(s.contactMessages ?? 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                  )}
                </section>

                <div className="db-grid">
                  <RankTable title="Pages" label="Page" rows={sumMaps(filled, 'pages')} empty="No page views yet." />
                  <RankTable
                    title="Referring sites"
                    label="Site"
                    rows={sumMaps(filled, 'referrers')}
                    empty="No visits from other sites yet."
                  />
                  <RankTable
                    title="Pages opened from LinkedIn"
                    label="Page"
                    rows={sumMaps(filled, 'linkedinPages')}
                    empty="No visits from LinkedIn yet."
                  />
                  <RankTable title="Devices" label="Device" rows={sumMaps(filled, 'devices')} empty="No page views yet." />
                  {load.extra.map((t) => (
                    <RankTable key={t.title} {...t} />
                  ))}
                </div>
              </>
            )}

            {view === 'stats' && (
            <section className="card db-card">
              <label className="db-switch">
                <input
                  type="checkbox"
                  checked={optedOut}
                  onChange={(e) => {
                    setOptedOut(e.target.checked);
                    setOptedOutState(e.target.checked);
                  }}
                />
                Don't count my own visits from this browser
              </label>
            </section>
            )}
          </>
        )}
      </div>
    </>
  );
};

export default MasterDashboard;
