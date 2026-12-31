// Build-time only (tools/prerender.mjs): renders each page to HTML and gives
// its title, description and link-preview data. Not part of the browser bundle.
import React, { StrictMode } from 'react';
import { prerender } from 'react-dom/static';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { articles } from 'content/articles_gen_dir/articleIndex';
import { pageTitle } from './usePageTitle';

export interface PageMeta {
  path: string;
  title: string;
  description: string;
  type: 'website' | 'article';
  published?: string; // YYYY-MM-DD, articles only
  tags?: string[]; // articles only: <head> only, never shown on the page
}

const SITE_DESCRIPTION =
  'Personal website of Your Name, Your Job Title: articles, projects, CV and contact.';

export const pages: PageMeta[] = [
  { path: '/', title: pageTitle(), description: SITE_DESCRIPTION, type: 'website' },
  {
    path: '/cv',
    title: pageTitle('My CV'),
    description: 'The CV of Your Name, Your Job Title.',
    type: 'website',
  },
  {
    path: '/articles',
    title: pageTitle('Articles'),
    description: 'Articles by Your Name.',
    type: 'website',
  },
  {
    path: '/projects',
    title: pageTitle('Projects'),
    description: 'Projects by Your Name.',
    type: 'website',
  },
  {
    path: '/contact',
    title: pageTitle('Contact'),
    description: 'Get in touch with Your Name: contact form, email and phone.',
    type: 'website',
  },
  ...articles.map(
    (a): PageMeta => ({
      path: `/articles/${a.fileName}`,
      title: pageTitle(a.title),
      description: a.description,
      type: 'article',
      published: a.fileName.slice(0, 10),
      tags: a.tags,
    }),
  ),
];

/** Written to build/404.html, which Hosting serves with a 404 status for unknown URLs. */
export const notFoundPage: PageMeta = {
  path: '/404',
  title: pageTitle('Page not found'),
  description: 'This page does not exist.',
  type: 'website',
};

/** The page's HTML, after every lazy-loaded route has resolved. */
export async function render(path: string): Promise<string> {
  const { prelude } = await prerender(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StrictMode>,
    // By default React moves large parts of a page into a hidden <div> and puts
    // them in place with an inline script. Our CSP blocks inline scripts, so
    // the home page was empty without JavaScript. This keeps the page whole.
    { progressiveChunkSize: Number.POSITIVE_INFINITY },
  );
  return new Response(prelude).text();
}
