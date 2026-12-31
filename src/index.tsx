import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, useLocation } from 'react-router-dom';
import App from './App';
import TerminalHeader from 'components/TerminalHeader';
import LoadingScreen from 'components/LoadingScreen';
import ErrorBoundary, { reloadOnce } from 'components/ErrorBoundary';
import { preloadRoute } from './AppRouter';
import { usePageViews } from './analytics';

const rootElement = document.getElementById('root');

// The 2-second intro plays only when a visitor opens the site on the landing
// page, once per browser session. Deep links, refreshes later in the session
// and every other page skip it.
const INTRO_SEEN_KEY = 'introSeen';

const shouldShowIntro = (): boolean => {
  if (window.location.pathname !== '/') return false;
  try {
    return sessionStorage.getItem(INTRO_SEEN_KEY) === null;
  } catch {
    return true; // storage blocked (e.g. some private modes): just show it
  }
};

const markIntroSeen = () => {
  try {
    sessionStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // ignore: worst case the intro plays again
  }
};

const Main = () => {
  usePageViews();
  const [isLoading, setIsLoading] = useState(shouldShowIntro);

  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => {
      markIntroSeen();
      setIsLoading(false);
    }, 2000);

    return () => clearTimeout(timer);
  }, [isLoading]);

  return (
    <>
      {isLoading ? (
        <LoadingScreen />
      ) : (
        <>
          <a className="skip-link" href="#main-content">Skip to content</a>
          <AutoShowHelloWorld />
          <App />
        </>
      )}
    </>
  );
};

const AutoShowHelloWorld: React.FC = () => {
  const location = useLocation();
  // Decided while rendering, not in an effect: an effect draws the page once
  // without the header and then pushes everything down by its height.
  if (location.pathname !== '/') return null;
  return <header><TerminalHeader /></header>;
};


// A release removes the previous version's files. A tab that was open during it
// then can't load the next page's code, so get the new version instead.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnce()) event.preventDefault();
});

if (rootElement) {
  // The pre-rendered page stays in place until its code has arrived. If that
  // fails, render anyway: the error boundary says what to do.
  preloadRoute(window.location.pathname)
    .catch(() => {})
    .then(() => {
      ReactDOM.createRoot(rootElement).render(
        <React.StrictMode>
          <ErrorBoundary>
            <BrowserRouter>
              <Main />
            </BrowserRouter>
          </ErrorBoundary>
        </React.StrictMode>
      );
    });
} else {
  console.error('Root element not found!');
}
