// articleIndex.ts
//
// Every article in ./articles, bundled into one small chunk. The list page and
// the article page both read from here, so opening either one costs a single
// request instead of one request per article (which happened one after another).
//
// To add an article, drop a YYYY-MM-DD-name.tsx file in ./articles that exports
// `title`, `description`, optional `tags` (not shown on the page, only in its
// <head> for search engines and link previews) and a default component. The date
// comes from the file name; the reading time is counted at build time.
import type React from 'react';
import wordCounts from 'virtual:article-stats';

interface ArticleModule {
  default: React.FC;
  title: string;
  description: string;
  tags?: string[];
}

export interface Article {
  fileName: string;
  title: string;
  description: string;
  tags: string[];
  date: Date;
  readingMinutes: number;
  Component: React.FC;
}

const WORDS_PER_MINUTE = 200;

const modules = import.meta.glob<ArticleModule>('./articles/*.tsx', { eager: true });

export const articles: Article[] = Object.entries(modules)
  .map(([path, mod]) => {
    const fileName = path.split('/').pop()!.replace(/\.tsx$/, '');
    return {
      fileName,
      title: mod.title,
      description: mod.description,
      tags: mod.tags ?? [],
      date: new Date(`${fileName.slice(0, 10)}T00:00:00Z`),
      readingMinutes: Math.max(1, Math.round((wordCounts[fileName] ?? 0) / WORDS_PER_MINUTE)),
      Component: mod.default,
    };
  })
  // File names start with the date, so this is newest first.
  .sort((a, b) => b.fileName.localeCompare(a.fileName));

export const findArticle = (fileName: string | undefined) =>
  articles.find((a) => a.fileName === fileName);

export const formatDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
