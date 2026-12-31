// AppRouter.tsx
import React, { lazy, Suspense, useState } from 'react';
import { Routes, Route, Navigate, matchPath } from 'react-router-dom';
import LandingPage from './content/LandingPage';

type Loader = () => Promise<{ default: React.ComponentType }>;

/**
 * A page in its own chunk, loaded on first visit. Unlike plain React.lazy, a
 * page that was preloaded is drawn at once: lazy always shows the fallback
 * first and then waits 300 ms, so the footer appeared at the top and jumped.
 */
function page(load: Loader) {
    let loaded: React.ComponentType | undefined;
    const Lazy = lazy(load);
    const Page: React.FC = () => {
        // Chosen once per visit: switching later would restart the page.
        const [Component] = useState<React.ComponentType>(() => loaded ?? Lazy);
        return <Component />;
    };
    return Object.assign(Page, {
        preload: async () => {
            loaded = (await load()).default;
        },
    });
}

// The landing page is the first screen, so it stays in the main bundle.
const AboutMe = page(() => import('content/about/AboutMe'));
const ContactPage = page(() => import('content/ContactPage'));
const Projects = page(() => import('components/Projects'));
const NotFound = page(() => import('./404'));
const LandingPageArticles = page(() => import('content/articles_gen_dir/LandingPageArticles'));
const ArticleRenderer = page(() => import('content/articles_gen_dir/ArticleRenderer'));
// Private dashboard: not linked anywhere, not in the sitemap, sign-in required.
const MasterDashboard = page(() => import('content/dashboard/MasterDashboard'));

const routes: { path: string; Page: React.ComponentType & { preload?: () => Promise<void> } }[] = [
    { path: '/', Page: LandingPage },
    { path: '/cv', Page: AboutMe },
    { path: '/articles', Page: LandingPageArticles },
    { path: '/articles/:fileName', Page: ArticleRenderer },
    { path: '/projects', Page: Projects },
    { path: '/contact', Page: ContactPage },
    { path: '/dashboard', Page: MasterDashboard },
    { path: '*', Page: NotFound },
];

/** Loads the code of the page at this address. index.tsx waits for it before the first render. */
export async function preloadRoute(pathname: string): Promise<void> {
    await routes.find((r) => matchPath(r.path, pathname))?.Page.preload?.();
}

const AppRouter: React.FC = () => {
    return (
        <Suspense fallback={null}>
            <Routes>
                {/* Old URL, kept so existing links keep working */}
                <Route path="/aboutme" element={<Navigate to="/cv" replace />} />
                {routes.map(({ path, Page }) => <Route key={path} path={path} element={<Page />} />)}
            </Routes>
        </Suspense>
    );
};

export default AppRouter;
