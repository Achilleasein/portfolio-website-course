// Vite plugin: writes build/sitemap.xml on every production build, so search
// engines find every page. Articles are read from the articles folder, so a new
// article is added automatically; its <lastmod> is the date in its file name.
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const SITE = 'https://example.com';
export const ARTICLES_DIR = resolve(import.meta.dirname, '../src/content/articles_gen_dir/articles');
const STATIC_PAGES = ['/', '/cv', '/articles', '/projects', '/contact'];

/** Article file names without ".tsx", newest first. */
export function articleSlugs(): string[] {
  return readdirSync(ARTICLES_DIR)
    .filter((f) => /^\d{4}-\d{2}-\d{2}-.+\.tsx$/.test(f))
    .map((f) => f.replace(/\.tsx$/, ''))
    .sort()
    .reverse();
}

export function sitemapXml(): string {
  const urls = [
    ...STATIC_PAGES.map((path) => `  <url><loc>${SITE}${path}</loc></url>`),
    ...articleSlugs().map(
      (slug) => `  <url><loc>${SITE}/articles/${slug}</loc><lastmod>${slug.slice(0, 10)}</lastmod></url>`,
    ),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export default function sitemap(): Plugin {
  return {
    name: 'sitemap',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemapXml() });
    },
  };
}
