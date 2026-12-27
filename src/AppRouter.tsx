// AppRouter.tsx
import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './content/LandingPage';

// The landing page is the first screen, so it stays in the main bundle.
// Other pages are split into their own chunks and loaded on first visit.
const AboutMe = lazy(() => import('content/about/AboutMe'));
const ContactPage = lazy(() => import('content/ContactPage'));
const Projects = lazy(() => import('components/Projects'));
const NotFound = lazy(() => import('./404'));
const LandingPageArticles = lazy(() => import('content/articles_gen_dir/LandingPageArticles'));
const ArticleRenderer = lazy(() => import('content/articles_gen_dir/ArticleRenderer'));
// Private dashboard: not linked anywhere, not in the sitemap, sign-in required.
const MasterDashboard = lazy(() => import('content/dashboard/MasterDashboard'));

const AppRouter: React.FC = () => {
    return (
        <Suspense fallback={null}>
            <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/cv" element={<AboutMe />} />
                {/* Old URL, kept so existing links keep working */}
                <Route path="/aboutme" element={<Navigate to="/cv" replace />} />
                <Route path="/articles" element={<LandingPageArticles />} />
                <Route path="/articles/:fileName" element={<ArticleRenderer />} />
                <Route path="/projects" element={<Projects />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/dashboard" element={<MasterDashboard />} />
                <Route path="*" element={<NotFound />} />
            </Routes>
        </Suspense>
    );
};

export default AppRouter;
