// Page-view counter and the private dashboard's data API.
//
//   POST /api/hit          { p: "/cv", r: document.referrer, w: screen width, s?: "linkedin" }
//   GET  /api/admin/stats  ?days=30, with "Authorization: Bearer <ID token>"
//   GET  /api/admin/docs   the operations handbook (docs/OPERATIONS.md), same auth
//   GET  /api/admin/deploys  GitHub, Hosting, Functions, billing and status (deploys.ts), same auth
//
// Counts are stored in Firestore, one document per UTC day in `stats_daily`
// (shape: see DayStats). Firestore's security rules deny all access from
// browsers (firestore.rules); only these functions, using the Admin SDK, can
// read or write it.
//
// Abuse limits for the public counter, in order:
//   1. POST + JSON only, tiny body, and the Origin must be one of the site's.
//   2. Bots and scripts (by user agent) are ignored.
//   3. Only real pages count: the path must be listed in the site's
//      sitemap.xml, so nobody can fill the database with made-up paths.
//   4. Rate limits per IP and per day; extra hits are silently dropped.
//   5. At most MAX_REFERRERS_PER_DAY referring sites a day, the rest "other".
//   6. One small instance at a time (maxInstances: 1) and the billing kill
//      switch (capBilling.ts) bound the cost of a flood.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { getApps, initializeApp } from "firebase-admin/app";
import { FieldPath, FieldValue, getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { RateLimiter } from "./contactValidation";
import { honeypotTables, type Stage, type TrapCounts } from "./honeypotLogic";
import { deploysReport, githubToken } from "./deploys";
import {
  LINKEDIN,
  MAX_REFERRERS_PER_DAY,
  STATIC_PAGES,
  dayKey,
  isAllowedOrigin,
  isBot,
  isOwner,
  isSessionFresh,
  parseDays,
  parseHit,
  parseSitemapPaths,
  rangeStart,
  type Hit,
} from "./statsLogic";

/** The only account that can open the dashboard (Google sign-in). */
const OWNER_EMAIL = "owner@example.com";

const EMULATOR = process.env.FUNCTIONS_EMULATOR === "true";
// Where the list of real pages comes from. The emulator reads it from the
// local hosting emulator (STATS_SITE_ORIGIN in functions/.env.local).
const SITE_ORIGIN = process.env.STATS_SITE_ORIGIN || "https://example.com";
const EXTRA_HOSTS = EMULATOR ? ["localhost", "127.0.0.1"] : [];

export const STATS_COLLECTION = "stats_daily";

/** One document per UTC day. */
export interface DayStats {
  date: string;
  views?: number;
  pages?: Record<string, number>;
  referrers?: Record<string, number>;
  /** Pages that visits from LinkedIn arrived on. */
  linkedinPages?: Record<string, number>;
  devices?: Record<string, number>;
  cvDownloads?: number;
  contactMessages?: number;
  /** Requests to the honeypot's decoys: step -> kind of client -> count. */
  honeypot?: TrapCounts;
}

function db() {
  if (getApps().length === 0) initializeApp();
  return getFirestore();
}

// ---- Known pages, from the sitemap (refreshed hourly) ---------------------

let pages = new Set(STATIC_PAGES);
let pagesFetchedAt = 0;
const PAGES_TTL_MS = 60 * 60 * 1000;

async function knownPages(): Promise<Set<string>> {
  if (Date.now() - pagesFetchedAt < PAGES_TTL_MS) return pages;
  pagesFetchedAt = Date.now(); // also on failure, so a broken fetch isn't retried on every hit
  try {
    const res = await fetch(`${SITE_ORIGIN}/sitemap.xml`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const fromSitemap = parseSitemapPaths(await res.text());
    if (fromSitemap.size > 0) pages = new Set([...STATIC_PAGES, ...fromSitemap]);
  } catch (err) {
    logger.warn("stats: could not read the sitemap, counting only the main pages", { error: String(err) });
  }
  return pages;
}

// ---- Writes ---------------------------------------------------------------

async function recordHitInDb(hit: Hit, now = new Date()) {
  const ref = db().collection(STATS_COLLECTION).doc(dayKey(now));
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const referrers = (snap.get("referrers") ?? {}) as Record<string, number>;
    let referrer = hit.referrer;
    // LinkedIn is always kept, so its count never ends up in "other".
    if (referrer && referrer !== LINKEDIN && !(referrer in referrers) && Object.keys(referrers).length >= MAX_REFERRERS_PER_DAY) {
      referrer = "other";
    }
    tx.set(
      ref,
      {
        date: dayKey(now),
        views: FieldValue.increment(1),
        pages: { [hit.path]: FieldValue.increment(1) },
        devices: { [hit.device]: FieldValue.increment(1) },
        ...(referrer ? { referrers: { [referrer]: FieldValue.increment(1) } } : {}),
        ...(referrer === LINKEDIN ? { linkedinPages: { [hit.path]: FieldValue.increment(1) } } : {}),
      },
      { merge: true },
    );
  });
}

/** Adds one to a daily event counter (CV downloads, contact messages). Never throws. */
export async function countEvent(field: "cvDownloads" | "contactMessages", now = new Date()): Promise<void> {
  try {
    await db()
      .collection(STATS_COLLECTION)
      .doc(dayKey(now))
      .set({ date: dayKey(now), [field]: FieldValue.increment(1) }, { merge: true });
  } catch (err) {
    logger.error(`stats: could not count ${field}`, err);
  }
}

/** Counts a request to one of the honeypot's decoys (honeypot.ts). Never throws. */
export async function countTrap(stage: Stage, client: string, now = new Date()): Promise<void> {
  try {
    await db()
      .collection(STATS_COLLECTION)
      .doc(dayKey(now))
      .set({ date: dayKey(now), honeypot: { [stage]: { [client]: FieldValue.increment(1) } } }, { merge: true });
  } catch (err) {
    logger.error("stats: could not count a honeypot request", err);
  }
}

// ---- POST /api/hit ----------------------------------------------------------

const hitsPerIp = new RateLimiter(60, 10 * 60 * 1000); // 60 page views per IP per 10 minutes
const hitsPerDay = new RateLimiter(10000, 24 * 60 * 60 * 1000); // 10,000 a day in total
const MAX_HIT_BYTES = 2048;

export const recordHit = onRequest(
  {
    region: "us-central1",
    // Same hard cost ceiling as the other functions (docs/SETUP.md "Cost limits").
    maxInstances: 1,
    concurrency: 1,
    cpu: "gcf_gen1",
    memory: "256MiB",
    timeoutSeconds: 10,
  },
  async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.set("X-Robots-Tag", "noindex, nofollow");

    if (req.method !== "POST") {
      res.set("Allow", "POST").status(405).send("Method Not Allowed");
      return;
    }
    if (!isAllowedOrigin(req.get("origin"), EXTRA_HOSTS)) {
      res.status(403).end();
      return;
    }
    if ((req.rawBody?.length ?? 0) > MAX_HIT_BYTES) {
      res.status(413).end();
      return;
    }
    // Ignored requests still get 204: nothing to learn from the response.
    if (isBot(req.get("user-agent"))) {
      res.status(204).end();
      return;
    }

    // navigator.sendBeacon may send the JSON as text/plain.
    let body: unknown = req.body;
    if (typeof body === "string" || Buffer.isBuffer(body)) {
      try {
        body = JSON.parse(body.toString());
      } catch {
        body = null;
      }
    }
    const hit = parseHit(body, await knownPages());
    if (!hit) {
      res.status(204).end();
      return;
    }
    if (!hitsPerIp.allow(req.ip ?? "unknown") || !hitsPerDay.allow("all")) {
      res.status(204).end();
      return;
    }

    try {
      await recordHitInDb(hit);
    } catch (err) {
      logger.error("stats: could not record a hit", err);
    }
    res.status(204).end();
  },
);

// ---- GET /api/admin/stats ---------------------------------------------------

const failedLogins = new RateLimiter(10, 10 * 60 * 1000); // 10 rejected tokens per IP per 10 minutes

export const adminStats = onRequest(
  {
    region: "us-central1",
    maxInstances: 1,
    concurrency: 1,
    cpu: "gcf_gen1",
    memory: "256MiB",
    // The Deploys tab waits on several APIs (each times out after 8 s).
    timeoutSeconds: 30,
    secrets: [githubToken],
  },
  async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.set("X-Robots-Tag", "noindex, nofollow");

    if (req.method !== "GET") {
      res.set("Allow", "GET").status(405).send("Method Not Allowed");
      return;
    }
    const ip = req.ip ?? "unknown";
    const match = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.get("authorization") ?? "");
    if (!match) {
      res.status(401).json({ error: "sign-in-required" });
      return;
    }

    let allowed = false;
    let fresh = false;
    try {
      // checkRevoked: a signed-out or disabled session stops working at once.
      const claims = await getAuthForApp().verifyIdToken(match[1], true);
      allowed = isOwner(claims, OWNER_EMAIL);
      fresh = isSessionFresh(claims, new Date());
      if (!allowed) logger.warn("stats: dashboard refused for a non-owner account", { uid: claims.uid });
    } catch (err) {
      logger.warn("stats: dashboard refused an invalid token", { error: String(err) });
    }
    if (!allowed) {
      // Rate-limit only failures, so the owner is never locked out.
      if (!failedLogins.allow(ip)) {
        res.status(429).json({ error: "rate-limited" });
        return;
      }
      res.status(403).json({ error: "not-allowed" });
      return;
    }
    if (!fresh) {
      // The owner, but signed in too long ago: the page asks to sign in again.
      res.status(401).json({ error: "session-expired" });
      return;
    }

    if (req.path.endsWith("/docs")) {
      res.status(200).type("text/markdown; charset=utf-8").send(handbook());
      return;
    }
    if (req.path.endsWith("/deploys")) {
      res.status(200).json(await deploysReport());
      return;
    }

    const days = parseDays(req.query.days);
    const start = rangeStart(new Date(), days);
    const snap = await db()
      .collection(STATS_COLLECTION)
      .where(FieldPath.documentId(), ">=", start)
      .orderBy(FieldPath.documentId())
      .get();
    const all = snap.docs.map((d) => ({ ...(d.data() as DayStats), date: d.id }));
    const stats = all.map(({ honeypot: _, ...day }) => day);
    res.status(200).json({ days, from: start, stats, extra: honeypotTables(all.map((d) => d.honeypot ?? {})) });
  },
);

// docs/OPERATIONS.md, copied into functions/docs/ by the build script, so the
// handbook is only ever served to the owner and never ships in the site's
// public JavaScript.
let handbookText: string | undefined;
function handbook(): string {
  handbookText ??= (() => {
    try {
      return readFileSync(join(__dirname, "..", "docs", "OPERATIONS.md"), "utf8");
    } catch {
      return "# Handbook missing\n\nThe functions were built without docs/OPERATIONS.md. Run `npm --prefix functions run build` and redeploy adminStats.";
    }
  })();
  return handbookText;
}

function getAuthForApp() {
  if (getApps().length === 0) initializeApp();
  return getAuth();
}
