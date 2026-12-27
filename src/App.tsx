import React, { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

// Custom components
import Navigation from "components/Nav";
import Footer from "components/Footer";
import AppRouter from "AppRouter";
import PCBContainer from "components/PCBBackground";
import { useTerminalReveal } from "useTerminalReveal";

import ReturnHome from "components/ReturnHome";

// Styles
import "styles/landing_page.css";
import "styles/elements/svg-placement.css";

const App: React.FC = () => {
    const [navigationHeight, setNavigationHeight] = useState(0);
    const [pcbOpacity, setPcbOpacity] = useState(0.7);
    const navigationRef = useRef<HTMLElement>(null);
    const centerBodyRef = useRef<HTMLDivElement>(null);
    const pcbRef = useRef<HTMLDivElement>(null);
    const appRef = useRef<HTMLDivElement>(null);
    useTerminalReveal(appRef);
    useFocusOnNavigation();

    useEffect(() => {
        if (navigationRef.current) {
            setNavigationHeight(navigationRef.current.offsetHeight);
            document.documentElement.style.setProperty('--navigation-height', `${navigationRef.current.offsetHeight}px`);
        }
    }, []);

    useEffect(() => {
        const checkOverlap = () => {
            if (!pcbRef.current || !centerBodyRef.current) return;

            const pcbRect = pcbRef.current.getBoundingClientRect();
            const centerBodyRect = centerBodyRef.current.getBoundingClientRect();

            // Check if the elements overlap
            const overlap = !(
                pcbRect.right < centerBodyRect.left ||
                pcbRect.left > centerBodyRect.right ||
                pcbRect.bottom < centerBodyRect.top ||
                pcbRect.top > centerBodyRect.bottom
            );

            if (overlap) {
                setPcbOpacity(0.2);
            } else {
                setPcbOpacity(0.7);
            }
        };

        // Initial check and then run it when window resizes
        checkOverlap();
        window.addEventListener('resize', checkOverlap);

        return () => {
            window.removeEventListener('resize', checkOverlap);
        };
    }, []);

    return (
        <div className="relative app-container" ref={appRef}>
            <div className="center-body" ref={centerBodyRef}>
                <Navigation/>
                <PCBContainer opacity={pcbOpacity} ref={pcbRef} />
                <main id="main-content" tabIndex={-1}>
                    <AppRouter />
                </main>
            </div>
            <AutoShowReturnHome />
            <Footer />
        </div>
    );
};

// Client-side navigation doesn't load a new page, so screen readers wouldn't
// notice it. Move focus to the main content (as a fresh page load would put
// the reader at the top) on every route change after the first render.
function useFocusOnNavigation() {
    const { pathname } = useLocation();
    const firstRender = useRef(true);
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }
        document.getElementById('main-content')?.focus({ preventScroll: true });
    }, [pathname]);
}

const AutoShowReturnHome: React.FC = () => {
    const location = useLocation();
    const [showReturnHome, setShowReturnHome] = useState(location.pathname !== "/");

    useEffect(() => {
        setShowReturnHome(location.pathname !== "/");
    }, [location.pathname]);

    // An article goes back to the article list; every other page goes home.
    const inArticle = location.pathname.startsWith("/articles/");
    const target = inArticle
        ? { to: "/articles", label: "Return to Articles" }
        : { to: "/", label: "Return to Home" };

    return showReturnHome ? (
        <div role="navigation" aria-label={inArticle ? "Back to articles" : "Back to home"}>
            <ReturnHome key={location.pathname} to={target.to} label={target.label} />
        </div>
    ) : null;
};

export default App;