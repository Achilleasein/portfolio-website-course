import React from 'react';
import { Link } from 'react-router-dom';
import './styles/landing_page.css';
import { usePageTitle } from 'usePageTitle';

const NotFound: React.FC = () => {
    usePageTitle('Page not found');
    return (
        <div className="center-body">
            <div className="page-main">
                <section className="card">
                    <h1 className="not-found-title">Page Not Found</h1>
                    <p>Sorry, the page you are looking for does not exist.</p>
                    <p><Link to="/">Return to Home</Link></p>
                </section>
            </div>
        </div>
    );
};

export default NotFound;