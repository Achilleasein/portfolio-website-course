// Date and reading time, shown on the article list and above each article.
// (Tags are not shown; they only go into the page's <head>, see entry-server.tsx.)
import React from 'react';
import { type Article, formatDate } from './articleIndex';

const ArticleMeta: React.FC<{ article: Article }> = ({ article }) => (
  <div className="article-meta">
    <time dateTime={article.fileName.slice(0, 10)}>{formatDate(article.date)}</time>
    <span aria-hidden="true">·</span>
    <span>{article.readingMinutes} min read</span>
  </div>
);

export default ArticleMeta;
