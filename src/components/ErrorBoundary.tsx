import React from 'react';

// Without an error boundary, React removes the whole page when any component
// throws, and the visitor is left with an empty dark screen.

const RELOADED_KEY = 'reloadedAt';
const RELOAD_PAUSE_MS = 60_000;

/** Reloads the page, but not twice within a minute, so a lasting fault can't loop. */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOADED_KEY));
    if (Date.now() - last < RELOAD_PAUSE_MS) return false;
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
  } catch {
    return false; // storage blocked: no way to tell, so leave it to the visitor
  }
  window.location.reload();
  return true;
}

export default class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main id="main-content">
        <section className="card" role="alert">
          <h1 className="not-found-title">This page didn't load</h1>
          <p>Something went wrong, or the connection dropped. Loading it again usually helps.</p>
          <p>
            <button type="button" className="primary-button" onClick={() => window.location.reload()}>
              Load again
            </button>
          </p>
          {/* A plain link: the router may be what failed. */}
          <p><a href="/">Return to Home</a></p>
        </section>
      </main>
    );
  }
}
