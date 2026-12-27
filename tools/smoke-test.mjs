#!/usr/bin/env node
// Checks that a deployed copy of the site works. Run by the deploy workflows
// right after a deploy; the live one rolls back to the previous version if
// this fails (see .github/workflows/firebase-hosting-merge.yml).
//
//   node tools/smoke-test.mjs <base url> [--build build]
//
// With --build, it first waits until the site serves this build (the main
// script in build/index.html), then checks every page in build/sitemap.xml.
// Without it, it checks the pages the live sitemap lists (used after a
// rollback, to confirm the old version is back and working).
//
// Read-only: the counter check sends a hit for a path that isn't a real page,
// which the counter ignores, so nothing is recorded.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith('--')) ?? 'https://example.com').replace(/\/$/, '');
const buildIdx = args.indexOf('--build');
const buildDir = buildIdx >= 0 ? args[buildIdx + 1] : null;

const ATTEMPTS = 6; // the CDN can take a little while to switch versions
const WAIT_MS = 10_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
const ok = (msg) => console.log(`  ok    ${msg}`);
const fail = (msg) => {
  failures++;
  console.log(`  FAIL  ${msg}`);
};

async function get(path, init = {}) {
  const url = new URL(path, base);
  url.searchParams.set('smoke', Date.now().toString()); // skip CDN caches
  return fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000), ...init });
}

const pathsFromSitemap = (xml) =>
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);

console.log(`Smoke test: ${base}`);

// 1. The deployed version is the one just built.
let html = '';
if (buildDir) {
  const built = readFileSync(join(buildDir, 'index.html'), 'utf8');
  const mainScript = built.match(/<script[^>]+src="(\/assets\/[^"]+\.js)"/)?.[1];
  if (!mainScript) throw new Error(`No main script in ${buildDir}/index.html`);
  for (let i = 1; i <= ATTEMPTS; i++) {
    const res = await get('/').catch((e) => ({ ok: false, status: String(e) }));
    html = res.ok ? await res.text() : '';
    if (html.includes(mainScript)) break;
    if (i < ATTEMPTS) await sleep(WAIT_MS);
  }
  if (html.includes(mainScript)) ok(`serves this build (${mainScript})`);
  else fail(`still not serving this build (${mainScript}) after ${ATTEMPTS} tries`);
} else {
  const res = await get('/');
  html = res.ok ? await res.text() : '';
  if (res.ok) ok('home page loads');
  else fail(`home page: HTTP ${res.status}`);
}

// 2. Every page loads, as pre-rendered HTML with the site's content.
const sitemap = buildDir
  ? readFileSync(join(buildDir, 'sitemap.xml'), 'utf8')
  : await (await get('/sitemap.xml')).text();
const pages = pathsFromSitemap(sitemap);
if (pages.length === 0) fail('no pages in the sitemap');
for (const path of pages) {
  const res = await get(path).catch((e) => ({ ok: false, status: String(e), headers: new Headers() }));
  const body = res.ok ? await res.text() : '';
  if (res.status === 200 && body.includes('Your Name') && body.includes('id="root"')) ok(path);
  else fail(`${path}: HTTP ${res.status}${res.ok ? ', unexpected content' : ''}`);
}

// 3. The scripts and styles the home page needs.
const assets = [...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]))];
if (assets.length === 0) fail('home page references no scripts or styles');
for (const a of assets) {
  const res = await get(a).catch((e) => ({ status: String(e) }));
  if (res.status === 200) ok(a);
  else fail(`${a}: HTTP ${res.status}`);
}

// 4. Security headers, and the private dashboard stays out of search engines.
const home = await get('/');
if (home.headers.get('content-security-policy')) ok('Content-Security-Policy header');
else fail('Content-Security-Policy header missing');
const dash = await get('/dashboard');
if (dash.status === 200 && /noindex/.test(dash.headers.get('x-robots-tag') ?? '')) ok('/dashboard (noindex)');
else fail(`/dashboard: HTTP ${dash.status}, X-Robots-Tag ${dash.headers.get('x-robots-tag')}`);

// 5. Unknown URLs are real 404s, still with the site's own page.
const missing = await get('/no-such-page');
if (missing.status === 404 && (await missing.text()).includes('id="root"')) ok('unknown page (404)');
else fail(`unknown page: HTTP ${missing.status}, expected 404 with the site's page`);

// 6. Hosting still routes the APIs to the functions (rewrites in firebase.json).
const checks = [
  ['counter', '/api/hit', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base }, body: '{"p":"/__smoke-test"}' }, 204],
  ['dashboard API refuses without sign-in', '/api/admin/stats', {}, 401],
  ['deploys API refuses without sign-in', '/api/admin/deploys', {}, 401],
  ['CV download refuses without a captcha', '/api/cv', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base }, body: '{}' }, 400],
  ['decoy answers (not counted, because of ?smoke)', '/example-trap/agents', {}, 200],
];
for (const [name, path, init, want] of checks) {
  const res = await get(path, init).catch((e) => ({ status: String(e) }));
  if (res.status === want) ok(`${name} (${want})`);
  else fail(`${name}: HTTP ${res.status}, expected ${want}`);
}

if (failures) {
  console.log(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll checks passed.');
