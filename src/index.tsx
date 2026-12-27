import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, useLocation } from 'react-router-dom';
import App from './App';
import TerminalHeader from 'components/TerminalHeader';
import LoadingScreen from 'components/LoadingScreen';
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
  const [showHelloWorld, setShowHelloWorld] = useState(false);

  useEffect(() => {
    if (location.pathname === "/") {
      setShowHelloWorld(true);
    } else {
      setShowHelloWorld(false);
    }
  }, [location.pathname]); // Runs on every route change

  if (!showHelloWorld) return null;
  return <header><TerminalHeader /></header>;
};


if (rootElement) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <BrowserRouter>
        <Main />
      </BrowserRouter>
    </React.StrictMode>
  );
} else {
  console.error('Root element not found!');
}