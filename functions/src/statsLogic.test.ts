import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dayKey,
  deviceFromWidth,
  isAllowedOrigin,
  isBot,
  isOwner,
  isSessionFresh,
  normalizePath,
  parseDays,
  parseHit,
  parseSitemapPaths,
  rangeStart,
  referrerHost,
} from "./statsLogic";

const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/</loc></url>
  <url><loc>https://example.com/cv</loc></url>
  <url><loc>https://example.com/articles/2021-02-16-ggj</loc><lastmod>2021-02-16</lastmod></url>
</urlset>`;
const pages = parseSitemapPaths(SITEMAP);

test("reads the page paths from the sitemap", () => {
  assert.deepEqual([...pages].sort(), ["/", "/articles/2021-02-16-ggj", "/cv"]);
});

test("only counts pages that exist", () => {
  assert.equal(normalizePath("/cv", pages), "/cv");
  assert.equal(normalizePath("/cv/", pages), "/cv");
  assert.equal(normalizePath("/cv?utm_source=x#top", pages), "/cv");
  assert.equal(normalizePath("/", pages), "/");
  for (const bad of ["/nope", "/articles/made-up", "cv", "", "/" + "a".repeat(300), 42, null, "/dashboard"]) {
    assert.equal(normalizePath(bad, pages), null, String(bad));
  }
});

test("keeps only the referring site's host name", () => {
  assert.equal(referrerHost("https://www.linkedin.com/feed/?trk=abc"), "linkedin.com");
  assert.equal(referrerHost("https://github.com/your-github-user"), "github.com");
  // our own pages, previews, non-web schemes, junk
  for (const bad of [
    "https://example.com/articles",
    "https://your-project-id--dev-abc123.web.app/",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "not a url",
    "http://localhost:3000/",
    "http://192.168.1.1/",
    "",
    42,
  ]) {
    assert.equal(referrerHost(bad), null, String(bad));
  }
});

test("counts every kind of LinkedIn visit as linkedin.com", () => {
  for (const r of [
    "https://www.linkedin.com/in/someone/",
    "https://uk.linkedin.com/",
    "https://lnkd.in/abc123",
    "android-app://com.linkedin.android",
    "android-app://com.linkedin.android/",
  ]) {
    assert.equal(referrerHost(r), "linkedin.com", r);
  }
  for (const r of ["https://linkedin.com.evil.example/", "https://notlinkedin.com/", "android-app://com.linkedin.android.evil", "android-app://com.example"]) {
    assert.notEqual(referrerHost(r), "linkedin.com", r);
  }
});

test("device class from the screen width", () => {
  assert.equal(deviceFromWidth(375), "mobile");
  assert.equal(deviceFromWidth(800), "tablet");
  assert.equal(deviceFromWidth(1920), "desktop");
  assert.equal(deviceFromWidth("wide"), "desktop");
});

test("parses a hit and rejects anything unexpected", () => {
  assert.deepEqual(parseHit({ p: "/cv", r: "https://google.com/", w: 390 }, pages), {
    path: "/cv",
    referrer: "google.com",
    device: "mobile",
  });
  // the LinkedIn hint only fills in a missing referrer
  assert.equal(parseHit({ p: "/cv", s: "linkedin" }, pages)?.referrer, "linkedin.com");
  assert.equal(parseHit({ p: "/cv", r: "https://github.com/", s: "linkedin" }, pages)?.referrer, "github.com");
  assert.equal(parseHit({ p: "/cv", s: "twitter" }, pages)?.referrer, null);
  assert.equal(parseHit({ p: "/cv", s: { x: 1 } }, pages)?.referrer, null);
  assert.equal(parseHit({ p: "/admin" }, pages), null);
  assert.equal(parseHit("/cv", pages), null);
  assert.equal(parseHit(null, pages), null);
});

test("filters bots and scripts", () => {
  assert.equal(isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), true);
  assert.equal(isBot("LinkedInBot/1.0"), true);
  assert.equal(isBot("curl/8.4.0"), true);
  assert.equal(isBot("Mozilla/5.0 HeadlessChrome/131.0"), true);
  assert.equal(isBot(undefined), true);
  assert.equal(isBot("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15"), false);
});

test("day keys are UTC", () => {
  assert.equal(dayKey(new Date("2026-11-29T23:30:00Z")), "2026-11-29");
  assert.equal(rangeStart(new Date("2026-11-29T10:00:00Z"), 1), "2026-11-29");
  assert.equal(rangeStart(new Date("2026-11-29T10:00:00Z"), 30), "2026-10-31");
  assert.equal(rangeStart(new Date("2026-03-01T10:00:00Z"), 2), "2026-02-28");
});

test("accepts hits only from the site's own origins", () => {
  assert.equal(isAllowedOrigin("https://example.com"), true);
  assert.equal(isAllowedOrigin("https://your-project-id--dev-abc123.web.app"), true);
  assert.equal(isAllowedOrigin(undefined), true);
  assert.equal(isAllowedOrigin("https://evil.example"), false);
  assert.equal(isAllowedOrigin("https://example.com.evil.example"), false);
  assert.equal(isAllowedOrigin("http://localhost:5002"), false);
  assert.equal(isAllowedOrigin("http://localhost:5002", ["localhost"]), true);
});

test("only the owner's verified Google account is the owner", () => {
  const owner = { email: "owner@example.com", email_verified: true, firebase: { sign_in_provider: "google.com" } };
  assert.equal(isOwner(owner, "owner@example.com"), true);
  assert.equal(isOwner({ ...owner, email: "Owner@Example.com" }, "owner@example.com"), true);
  assert.equal(isOwner({ ...owner, email: "someone@gmail.com" }, "owner@example.com"), false);
  assert.equal(isOwner({ ...owner, email_verified: false }, "owner@example.com"), false);
  // an email/password account with the same address must not pass
  assert.equal(isOwner({ ...owner, firebase: { sign_in_provider: "password" } }, "owner@example.com"), false);
  assert.equal(isOwner({}, "owner@example.com"), false);
});

test("a sign-in opens the dashboard for 12 hours, however often the token is renewed", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  const signedIn = (iso: string) => ({ auth_time: Date.parse(iso) / 1000 });
  assert.equal(isSessionFresh(signedIn("2026-12-26T11:59:00Z"), now), true);
  assert.equal(isSessionFresh(signedIn("2026-12-26T00:00:01Z"), now), true);
  assert.equal(isSessionFresh(signedIn("2026-12-26T00:00:00Z"), now), false);
  assert.equal(isSessionFresh(signedIn("2026-11-01T00:00:00Z"), now), false);
  assert.equal(isSessionFresh(signedIn("2026-12-26T12:04:00Z"), now), true); // clock skew
  assert.equal(isSessionFresh(signedIn("2026-12-27T00:00:00Z"), now), false);
  assert.equal(isSessionFresh({}, now), false);
  assert.equal(isSessionFresh({ auth_time: NaN }, now), false);
});

test("dashboard range is 1-90 days, 30 by default", () => {
  assert.equal(parseDays("7"), 7);
  assert.equal(parseDays("90"), 90);
  for (const bad of ["0", "91", "abc", undefined, "7.5", "-3"]) assert.equal(parseDays(bad), 30, String(bad));
});
