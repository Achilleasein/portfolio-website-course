// content/articles_gen_dir/ArticleRenderer.tsx
import React from 'react';
import { useParams } from 'react-router-dom';
import { findArticle } from './articleIndex';
import NotFound from '../../404';
import { usePageTitle } from 'usePageTitle';
import ArticleMeta from './ArticleMeta';
import 'styles/landing_page.css';
import 'styles/articles.css';

const ArticleRenderer: React.FC = () => {
  const { fileName } = useParams<{ fileName: string }>();
  const article = findArticle(fileName);
  usePageTitle(article ? article.title : 'Page not found');

  // Unknown article names get the normal 404 page instead of a stuck
  // "loading..." message.
  if (!article) return <NotFound />;

  const { Component } = article;
  // Every article gets the same card, with its date, reading time and tags
  // on top. Article files only contain their own content.
  return (
    <div className="page-main">
      <article className="card card-static article-page">
        <ArticleMeta article={article} />
        <Component />
      </article>
    </div>
  );
};

export default ArticleRenderer;
