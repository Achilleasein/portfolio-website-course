// Pure logic for the page-view counter and the dashboard (stats.ts).
// No Firebase imports, so it is unit-tested directly (statsLogic.test.ts).
//
// What is stored, per UTC day: total views, views per page, the referring
// site's host name, a device class from the screen width, CV downloads and
// contact messages. No IP addresses, user agents, cookies or identifiers, so
// nothing in it is personal data.

/** Hosts the site is served from. Hits from other origins are refused. */
export const SITE_HOSTS = ["example.com", "your-project-id.web.app", "your-project-id.firebaseapp.com"];

/** Pages that are counted even when the sitemap can't be fetched. */
export const STATIC_PAGES = ["/", "/cv", "/articles", "/projects", "/contact"];

/** At most this many referring sites per day; the rest are counted as "other". */
export const MAX_REFERRERS_PER_DAY = 50;

export type Device = "mobile" | "tablet" | "desktop";

export interface Hit {
  path: string;
  referrer: string | null; // host name, e.g. "linkedin.com"
  device: Device;
}

/** Every way a LinkedIn visit shows up is counted under this one name. */
export const LINKEDIN = "linkedin.com";

/** LinkedIn's site, its regional subdomains and its link shortener. */
function isLinkedInHost(host: string): boolean {
  return host === "linkedin.com" || host.endsWith(".linkedin.com") || host === "lnkd.in";
}

// Crawlers, link-preview fetchers, monitoring and headless browsers.
const BOT_UA = /bot|crawl|spider|slurp|preview|fetch|monitor|headless|lighthouse|python|curl|wget|httpclient|java\/|go-http|axios|node-fetch|scrapy|phantom|selenium|playwright|puppeteer/i;

export function isBot(userAgent: string | undefined): boolean {
  return !userAgent || BOT_UA.test(userAgent);
}

/** Paths listed in the site's sitemap.xml ("https://example.com/cv" -> "/cv"). */
export function parseSitemapPaths(xml: string): Set<string> {
  const paths = new Set<string>();
  for (const m of xml.matchAll(/<loc>\s*https?:\/\/[^/<\s]+(\/[^<\s]*)?\s*<\/loc>/g)) {
    paths.add(normalizeTrailingSlash(m[1] ?? "/"));
  }
  return paths;
}

function normalizeTrailingSlash(p: string): string {
  return p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
}

/** The page's path if it is a real page of the site, otherwise null. */
export function normalizePath(raw: unknown, pages: Set<string>): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 200 || !raw.startsWith("/")) return null;
  const path = normalizeTrailingSlash(raw.split(/[?#]/)[0]);
  return pages.has(path) ? path : null;
}

/** The external site a visitor came from, as a bare host name, or null. */
export function referrerHost(raw: unknown, ownHosts: string[] = SITE_HOSTS): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return null;
  // The LinkedIn Android app sends its package as the referrer.
  if (/^android-app:\/\/com\.linkedin\.android(\/|$)/i.test(raw)) return LINKEDIN;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (ownHosts.includes(host) || (host.startsWith("your-project-id") && host.endsWith(".web.app"))) return null;
  if (host.length > 100 || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return null;
  return isLinkedInHost(host) ? LINKEDIN : host;
}

export function deviceFromWidth(raw: unknown): Device {
  const w = typeof raw === "number" && Number.isFinite(raw) ? raw : 1280;
  if (w < 600) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

/**
 * Validates the JSON body of POST /api/hit.
 *
 * `s: "linkedin"` is the browser's hint that the visit came from LinkedIn
 * when there's no referrer to say so: the page was opened in LinkedIn's
 * in-app browser, or the link carried `utm_source=linkedin`. It is only
 * used when there's no referrer, and any other value is ignored.
 */
export function parseHit(body: unknown, pages: Set<string>): Hit | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const path = normalizePath(b.p, pages);
  if (!path) return null;
  const referrer = referrerHost(b.r) ?? (b.s === "linkedin" ? LINKEDIN : null);
  return { path, referrer, device: deviceFromWidth(b.w) };
}

/** UTC day key, e.g. "2026-11-29": one stats document per day. */
export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** First day key of a range of `days` days ending today. */
export function rangeStart(today: Date, days: number): string {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return dayKey(d);
}

/** Whether the origin of a request (its Origin header) is one of the site's. */
export function isAllowedOrigin(origin: string | undefined, extraHosts: string[] = []): boolean {
  if (!origin) return true; // same-origin requests through Hosting may omit it
  try {
    const host = new URL(origin).hostname;
    return (
      SITE_HOSTS.includes(host) ||
      extraHosts.includes(host) ||
      // preview channels: your-project-id--<channel>-<hash>.web.app
      /^your-project-id--[a-z0-9-]+\.web\.app$/.test(host)
    );
  } catch {
    return false;
  }
}

/** How long one Google sign-in opens the dashboard. Same value in src/content/dashboard/session.ts. */
export const MAX_SESSION_HOURS = 12;

/** Claims of a verified Firebase ID token that the dashboard checks. */
export interface TokenClaims {
  email?: string;
  email_verified?: boolean;
  firebase?: { sign_in_provider?: string };
  /** When the user last signed in (seconds). Refreshing a token doesn't change it. */
  auth_time?: number;
}

/**
 * Whether the sign-in behind a token is recent enough. ID tokens last an
 * hour, but Firebase renews them for as long as the browser keeps its refresh
 * token, which never expires. auth_time stays the same through renewals, so
 * this ends every session, including one copied to another machine.
 */
export function isSessionFresh(claims: TokenClaims, now: Date, maxHours = MAX_SESSION_HOURS): boolean {
  if (typeof claims.auth_time !== "number" || !Number.isFinite(claims.auth_time)) return false;
  const ageSeconds = now.getTime() / 1000 - claims.auth_time;
  return ageSeconds >= -300 && ageSeconds < maxHours * 3600; // 5 minutes of clock skew
}

/** Only the site owner's verified Google account may read the dashboard. */
export function isOwner(claims: TokenClaims, ownerEmail: string): boolean {
  return (
    claims.email?.toLowerCase() === ownerEmail.toLowerCase() &&
    claims.email_verified === true &&
    claims.firebase?.sign_in_provider === "google.com"
  );
}

export function parseDays(raw: unknown): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 90 ? n : 30;
}
