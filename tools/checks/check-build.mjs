#!/usr/bin/env node
// Checks the finished build before it is deployed: every page's title, address
// and link preview, links between pages, what the CSP would block, things that
// must never ship, and download sizes. Fast, and without a browser.
//
//   npm run build && node tools/checks/check-build.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { findSecrets } from './secrets.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const BUILD = resolve(ROOT, 'build');
const SITE = 'https://example.com';
const hosting = JSON.parse(readFileSync(join(ROOT, 'firebase.json'), 'utf8')).hosting;

/** Gzipped kB. Raise one only on purpose, in the commit that needs it. */
const BUDGET = {
    'the main script': [/^index-.*\.js$/, 100],
    'the main styles': [/^index-.*\.css$/, 6],
    'the dashboard': [/^MasterDashboard-.*\.js$/, 45],
    'any other script': [/\.js$/, 10],
};
const MAX_IMAGE_KB = 160; // a picture shown on a page (raw)
const FULL_SIZE_PHOTO = /^travel(-1280|-1920)?-[\w-]+\.jpg$/; // larger screens, and the full photo behind a link

const problems = [];
const problem = (text) => problems.push(text);

const files = readdirSync(BUILD, { recursive: true }).filter((f) => statSync(join(BUILD, f)).isFile());
const read = (f) => readFileSync(join(BUILD, f), 'utf8');
const has = (path) => {
    const p = path.replace(/^\//, '').replace(/[?#].*$/, '');
    return p === '' || files.includes(p) || files.includes(`${p}.html`);
};
const redirected = (path) => hosting.redirects.some((r) => r.source === path);

// ---- Pages ----
const pages = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const html = files.filter((f) => f.endsWith('.html'));
const listed = new Set(pages.map((p) => (p === '/' ? 'index.html' : `${p.slice(1)}.html`)).concat('404.html'));
for (const f of listed) if (!html.includes(f)) problem(`${f}: in the sitemap, but not built`);
for (const f of html) if (!listed.has(f)) problem(`${f}: built, but not in the sitemap`);

const seen = { title: new Map(), description: new Map() };
for (const f of html) {
    const text = read(f);
    const pick = (re) => text.match(re)?.[1];
    const title = pick(/<title>([^<]*)<\/title>/);
    const description = pick(/<meta name="description" content="([^"]*)">/);
    for (const [what, value] of Object.entries({ title, description })) {
        if (!value) problem(`${f}: no ${what}`);
        else if (seen[what].has(value)) problem(`${f}: same ${what} as ${seen[what].get(value)}`);
        else seen[what].set(value, f);
    }
    for (const tag of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'])
        if (!pick(new RegExp(`<meta property="${tag}" content="([^"]+)">`))) problem(`${f}: no ${tag}`);
    const image = pick(/<meta property="og:image" content="([^"]+)">/);
    if (image && !has(new URL(image).pathname)) problem(`${f}: its preview picture ${image} isn't in the build`);

    if (f === '404.html') {
        if (!/<meta name="robots" content="noindex">/.test(text)) problem(`${f}: search engines could list it`);
    } else {
        const path = f === 'index.html' ? '/' : `/${f.replace(/\.html$/, '')}`;
        if (pick(/<link rel="canonical" href="([^"]+)">/) !== SITE + path) problem(`${f}: wrong canonical address`);
    }
    if ((text.match(/<h1[\s>]/g) ?? []).length !== 1) problem(`${f}: needs exactly one <h1>`);

    // The CSP blocks these, so whatever they do won't happen on the real site.
    if (/<script(?![^>]*\ssrc=)[^>]*>/.test(text)) problem(`${f}: has an inline script`);
    if (/\son[a-z]+="/.test(text)) problem(`${f}: has an inline event handler`);

    for (const [, link] of text.matchAll(/(?:href|src)="(\/[^"/][^"]*|\/)"/g))
        if (!has(link) && !redirected(link)) problem(`${f}: links to ${link}, which doesn't exist`);
    if (/(?:href|src)="http:\/\//.test(text)) problem(`${f}: has an http:// link`);
}

// ---- Things that must never ship ----
const FORBIDDEN = [
    [/\.map$/, 'a source map'],
    [/(^|\/)\.(?!well-known)/, 'a hidden file'],
    [/\.(env|pem|key|ts|tsx|md)$/, 'a source or key file'],
    [/\.pdf$/i, 'a PDF (the CV has no public address)'],
];
for (const f of files) {
    for (const [re, what] of FORBIDDEN) if (re.test(f)) problem(`${f}: ${what} in the build`);
    if (!/\.(js|css|html|json|txt|xml)$/.test(f)) continue;
    const text = read(f);
    for (const s of findSecrets(text)) problem(`${f}: contains ${s.kind}`);
    // Left over from a build for the emulators (VITE_... variables).
    if (/127\.0\.0\.1:9099|6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ/.test(text)) problem(`${f}: built for the emulators; build again without the VITE_ variables`);
    // The dashboard's code is public and must not give the decoys away.
    if (/\.js$/.test(f) && /honeypot|example-trap/i.test(text)) problem(`${f}: mentions the honeypot`);
}

// ---- Sizes ----
const sizes = [];
for (const f of readdirSync(join(BUILD, 'assets'))) {
    const raw = readFileSync(join(BUILD, 'assets', f));
    const limit = Object.entries(BUDGET).find(([, [re]]) => re.test(f));
    if (limit) {
        const kb = gzipSync(raw, { level: 9 }).length / 1024;
        const [name, [, max]] = limit;
        if (name !== 'any other script') sizes.push(`${name} ${kb.toFixed(1)} of ${max} kB`);
        if (kb > max) problem(`${f}: ${name} is ${kb.toFixed(1)} kB compressed, over its limit of ${max} kB`);
    } else if (/\.(png|jpe?g|gif|webp|avif|svg)$/.test(f) && raw.length / 1024 > MAX_IMAGE_KB && !FULL_SIZE_PHOTO.test(f)) {
        problem(`${f}: a ${Math.round(raw.length / 1024)} kB picture, over the limit of ${MAX_IMAGE_KB} kB`);
    }
}
if (!existsSync(join(BUILD, 'robots.txt'))) problem('robots.txt is missing');

if (problems.length) {
    console.log(`${problems.length} problem(s) in the build:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    process.exit(1);
}
console.log(`The build is fine: ${html.length} pages, ${files.length} files; ${sizes.join(', ')}.`);
