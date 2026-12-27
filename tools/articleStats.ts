// Vite plugin: provides `virtual:article-stats`, the number of words in each
// article (keyed by file name without ".tsx"), counted from the text in its
// JSX at build time. Used for the "N min read" labels, at no runtime cost.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { ARTICLES_DIR, articleSlugs } from './sitemap.ts';

const ID = 'virtual:article-stats';
const RESOLVED = '\0' + ID;

export function countWords(source: string): number {
  // Text between JSX tags, e.g. <p>Some words</p>; skips code in {...}.
  const text = [...source.matchAll(/>([^<>{}]+)</g)].map((m) => m[1]).join(' ');
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export default function articleStats(): Plugin {
  return {
    name: 'article-stats',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return;
      const words = Object.fromEntries(
        articleSlugs().map((slug) => [slug, countWords(readFileSync(resolve(ARTICLES_DIR, `${slug}.tsx`), 'utf8'))]),
      );
      return `export default ${JSON.stringify(words)};`;
    },
    // Recount when an article changes in the dev server.
    handleHotUpdate({ file, server }) {
      if (!file.startsWith(ARTICLES_DIR)) return;
      const mod = server.moduleGraph.getModuleById(RESOLVED);
      if (mod) server.moduleGraph.invalidateModule(mod);
    },
  };
}
