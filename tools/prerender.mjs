// Runs after `vite build` (see the "build" script in package.json).
//
// Writes one HTML file per page (build/index.html, build/cv.html,
// build/articles/<slug>.html, ..., and build/404.html) with that page's title, description,
// canonical URL and link-preview (Open Graph) tags, and its content already
// rendered inside #root. Search engines, link previews (LinkedIn, Slack, ...)
// and visitors without JavaScript get a real page; Firebase Hosting serves
// these files for the clean URLs ("cleanUrls" in firebase.json).
//
// With JavaScript on, the pre-rendered markup stays hidden and the app renders
// as before, so the terminal-style reveal still plays without a flash of the
// page beforehand. The CSP blocks inline scripts but allows inline styles,
// hence the <style>/<noscript> pair.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
const BUILD = resolve(ROOT, 'build');
const SSR = resolve(ROOT, 'build-ssr');
const SITE = 'https://example.com';

const { pages, notFoundPage, render } = await import(pathToFileURL(resolve(SSR, 'entry-server.js')).href);
const template = readFileSync(resolve(BUILD, 'index.html'), 'utf8');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Replace exactly one occurrence, or fail the build (a template change would break this silently). */
function replaceOnce(html, pattern, replacement, what) {
  const matches = html.match(new RegExp(pattern.source, 'g'));
  if (!matches || matches.length !== 1) throw new Error(`prerender: expected one ${what} in index.html, found ${matches?.length ?? 0}`);
  return html.replace(pattern, replacement);
}

// Stylesheets of the lazy-loaded pages normally arrive with their JavaScript;
// without JavaScript, link them all (only those visitors download them).
const lazyCss = readdirSync(resolve(BUILD, 'assets'))
  .filter((f) => f.endsWith('.css') && !template.includes(`/assets/${f}`))
  .map((f) => `<link rel="stylesheet" href="/assets/${f}">`)
  .join('');

const HIDE = [
  '<style>#root>[data-prerendered]{display:none}</style>',
  `<noscript><style>#root>[data-prerendered]{display:block}</style>${lazyCss}</noscript>`,
].join('\n    ');

for (const page of [...pages, notFoundPage]) {
  const body = await render(page.path);
  if (body.length < 200) throw new Error(`prerender: ${page.path} rendered almost nothing`);

  const url = `${SITE}${page.path}`;
  let html = template;
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`, '<title>');
  html = replaceOnce(html, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(page.description)}">`, 'meta description');
  // The 404 page stands in for any unknown URL, so it has no address of its own.
  const canonical = page === notFoundPage ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`;
  html = replaceOnce(html, /<link rel="canonical" href="[^"]*">/, canonical, 'canonical link');
  html = replaceOnce(html, /<meta property="og:type" content="[^"]*">/, `<meta property="og:type" content="${page.type}">`, 'og:type');
  html = replaceOnce(html, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(page.title)}">`, 'og:title');
  html = replaceOnce(html, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(page.description)}">`, 'og:description');
  html = replaceOnce(html, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`, 'og:url');
  const extraHead = [
    page.published && `<meta property="article:published_time" content="${page.published}">`,
    // Tags aren't shown on the page; they're only here, for search engines and link previews.
    ...(page.tags ?? []).map((t) => `<meta property="article:tag" content="${esc(t)}">`),
    page.tags?.length && `<meta name="keywords" content="${esc(page.tags.join(', '))}">`,
    HIDE,
  ]
    .filter(Boolean)
    .join('\n    ');
  html = replaceOnce(html, /<\/head>/, `    ${extraHead}\n</head>`, '</head>');
  html = replaceOnce(html, /<div id="root"><\/div>/, `<div id="root"><div data-prerendered>${body}</div></div>`, 'empty #root');

  const file = page.path === '/' ? resolve(BUILD, 'index.html') : resolve(BUILD, `${page.path.slice(1)}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  console.log(`prerendered ${page.path.padEnd(42)} ${(html.length / 1024).toFixed(1)} kB`);
}

rmSync(SSR, { recursive: true, force: true });
