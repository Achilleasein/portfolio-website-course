import React from 'react';
import { usePageTitle } from 'usePageTitle';
import Contact from 'components/Contact';
import Hobbies from 'content/Hobbies';
import Intro from 'content/home/Intro';
import Experience from 'content/home/Experience';
import Community from 'content/home/Community';

// styles imports
import 'styles/landing_page.css';

const LandingPage: React.FC = () => {
    usePageTitle();
    return (
        <div className="center-body">
        <div className="page-main">
            <Intro />
            <Experience />
            <Community />
            <Hobbies />
            <Contact />
        </div>
        </div>
    );
};

export default LandingPage;
