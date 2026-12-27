// content/articles_gen_dir/LandingPageArticles.tsx
import React from 'react';
import { Link } from 'react-router-dom';

// Import custom components
import TypingHeader from 'components/TypingHeader';
import { articles } from './articleIndex';
import ArticleMeta from './ArticleMeta';
import { usePageTitle } from 'usePageTitle';

// Import styles
import 'styles/landing_page.css';
import 'styles/articles.css';

const LandingPageArticles: React.FC = () => {
  usePageTitle('Articles');

  return (
    <>
      <TypingHeader text="Articles" />
      <div className="page-main">
        <ul className="article-list">
          {articles.map((article) => (
            <li key={article.fileName} className="article-list-item">
              <div className="card article-list-card">
                <Link className="article-card-link" to={`/articles/${article.fileName}`}>
                  <h2>{article.title}</h2>
                  <p>{article.description}</p>
                </Link>
                <ArticleMeta article={article} />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
};

export default LandingPageArticles;
