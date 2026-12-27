import React from 'react';

interface Role {
  company: string;
  role?: string; // shown next to the company when set
  details: React.ReactNode;
}

const roles: Role[] = [
  { company: 'Company One', role: 'Your Job Title', details: 'Placeholder: what you do there, in a sentence or two.' },
  { company: 'Company Two', role: 'Previous Job Title', details: 'Placeholder: what you did and what came of it.' },
  { company: 'Company Three', details: 'Placeholder: a role without a title still looks fine.' },
];

const Experience: React.FC = () => (
  <section id="experience" className="card">
    <h2>Experience</h2>
    <ul className="experience-list">
      {roles.map(({ company, role, details }) => (
        <li key={company}>
          <h3>
            {company}
            {role && <span className="experience-role"> {role}</span>}
          </h3>
          <p>{details}</p>
        </li>
      ))}
    </ul>
  </section>
);

export default Experience;
