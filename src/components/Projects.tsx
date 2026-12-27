import React from 'react';

// Import custom components
import TypingHeader from 'components/TypingHeader';
import { usePageTitle } from 'usePageTitle';

// Import styles
import 'styles/landing_page.css';
// Project cards reuse the .article-card styles. Import them here so they are
// present when /projects is the first page loaded (routes are code-split).
import 'styles/articles.css';

// Thumbnails, 16:9 (bundled by Vite)
import placeholderImage from 'assets/placeholders/project.svg';

interface ProjectLink {
  label: string; // visible text, e.g. "Play Game"
  href: string;
}

interface Project {
  title: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  links: ProjectLink[];
}

const projects: Project[] = [
  {
    title: 'Project one',
    description: 'Placeholder: what it does, what it is made with and why you built it.',
    imageUrl: placeholderImage,
    imageAlt: 'Placeholder for a screenshot of project one',
    links: [
      { label: 'GitHub Repository', href: 'https://github.com/your-github-user/project-one' },
      { label: 'Try It', href: 'https://example.com/project-one' },
    ],
  },
  {
    title: 'Project two',
    description: 'Placeholder: a second project, with one link.',
    imageUrl: placeholderImage,
    imageAlt: 'Placeholder for a screenshot of project two',
    links: [{ label: 'GitHub Repository', href: 'https://github.com/your-github-user/project-two' }],
  },
];

const Projects: React.FC = () => {
  usePageTitle('Projects');

  return (
    <>
      <TypingHeader text="Projects" />
      <div className="project-container">
        {projects.map((project) => (
          <div key={project.title} className="article-card project-card">
            <div className="project-text">
              <h2 className="project-title">{project.title}</h2>
              <p>{project.description}</p>
              <div className="project-links">
                {project.links.map((link, i) => (
                  <React.Fragment key={link.href}>
                    {i > 0 && <span aria-hidden="true"> | </span>}
                    <a href={link.href} target="_blank" rel="noopener noreferrer">
                      {link.label}
                      {/* Every card has the same link texts, so screen readers also hear which project it is. */}
                      <span className="visually-hidden">: {project.title} (opens in a new tab)</span>
                    </a>
                  </React.Fragment>
                ))}
              </div>
            </div>
            <img src={project.imageUrl} alt={project.imageAlt} className="project-image" loading="lazy" width={240} height={135} />
          </div>
        ))}
      </div>
    </>
  );
};

export default Projects;
