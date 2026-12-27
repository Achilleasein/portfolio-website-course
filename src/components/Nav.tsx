//  general imports
import React from 'react';
import { Link, NavLink } from 'react-router-dom';

// style and asset imports
import siteIcon from 'assets/placeholders/logo.svg';

const Navigation: React.FC = () => {
    return (
        <nav aria-label="Main">
            <div className="nav-left">
                <Link to="/">
                    <img 
                        src={siteIcon}
                        alt="Home"
                        className="site-icon"
                    />
                </Link>
            </div>
            <ul className="nav-right">
                {/* NavLink marks the current page with aria-current="page" */}
                <li><NavLink to="/cv">My CV</NavLink></li>
                <li><NavLink to="/articles">Articles</NavLink></li>
                <li><NavLink to="/projects">Projects</NavLink></li>
                <li><NavLink to="/contact">Contact</NavLink></li>
            </ul>
        </nav>
    );
};

export default Navigation;
