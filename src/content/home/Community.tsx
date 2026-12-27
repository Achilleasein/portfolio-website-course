import React from 'react';
import { Link } from 'react-router-dom';

const External: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
  <a href={href} className="a-inline-href" target="_blank" rel="noopener noreferrer">
    {children}
    <span className="visually-hidden"> (opens in a new tab)</span>
  </a>
);

const Community: React.FC = () => (
  <section id="community" className="card">
    <h2>Community &amp; talks</h2>
    <ul className="community-list">
      <li>
        <strong>Placeholder meetup</strong>: a talk about something (<External href="https://example.com/">slides</External>).
      </li>
      <li>
        <strong>Placeholder event</strong>: see the <Link to="/projects" className="a-inline-href">projects page</Link>.
      </li>
    </ul>
  </section>
);

export default Community;
