import React from 'react';

import {FaLinkedin, FaGithub } from 'react-icons/fa';



// Footer component
const Footer: React.FC = () => {
    return (
        <footer>
            <p>&copy; {new Date().getFullYear()} Your Name | Hosted on Firebase | Deployed with GitHub</p>
            <p className="social-links">
                Find me on:
                <a href="https://www.linkedin.com/in/your-profile/" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn profile (opens in a new tab)">
                    <FaLinkedin aria-hidden="true" />
                </a>
                <span aria-hidden="true">|</span>
                <a href="https://github.com/your-github-user" target="_blank" rel="noopener noreferrer" aria-label="GitHub profile (opens in a new tab)">
                    <FaGithub aria-hidden="true" />
                </a>
            </p>
        </footer>
    );
};

export default Footer;
