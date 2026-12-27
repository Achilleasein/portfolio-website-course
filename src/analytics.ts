// analytics.ts
//
// Privacy-friendly page-view counting with the site's own counter
// (POST /api/hit, functions/src/stats.ts). No cookies, no third parties and
// nothing that identifies a visitor: only the page, the referring site's
// host name (or a "came from LinkedIn" hint) and a device class from the
// screen width. So no consent banner is needed.
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/** The private dashboard: never counted. */
export const DASHBOARD_PATH = '/dashboard';

// Only count real visits: not local dev, emulators or PR preview channels.
const PRODUCTION_HOSTS = ['example.com', 'your-project-id.web.app', 'your-project-id.firebaseapp.com'];

/** Set by the dashboard's "Don't count my visits" switch, per browser. */
export const OPT_OUT_KEY = 'statsOptOut';

export function isOptedOut(): boolean {
    try {
        return localStorage.getItem(OPT_OUT_KEY) === '1';
    } catch {
        return false;
    }
}

export function setOptedOut(value: boolean) {
    try {
        if (value) localStorage.setItem(OPT_OUT_KEY, '1');
        else localStorage.removeItem(OPT_OUT_KEY);
    } catch {
        // storage blocked: the setting just isn't remembered
    }
}

function shouldCount(path: string): boolean {
    const local = import.meta.env.VITE_COUNT_LOCALHOST === '1'; // emulator testing
    if (!PRODUCTION_HOSTS.includes(window.location.hostname) && !local) return false;
    if (path === DASHBOARD_PATH) return false;
    if (navigator.doNotTrack === '1') return false; // respect Do Not Track
    if (navigator.webdriver) return false; // automated browsers
    if (isOptedOut()) return false;
    return true;
}

/**
 * Whether this visit came from LinkedIn when the referrer can't say so:
 * LinkedIn's in-app browser often sends none, and a link shared with
 * `?utm_source=linkedin` says so itself. The user agent is only read here,
 * in the browser; only the yes/no hint is sent.
 */
function cameFromLinkedIn(): boolean {
    if (/LinkedInApp/i.test(navigator.userAgent)) return true;
    try {
        return new URLSearchParams(window.location.search).get('utm_source')?.toLowerCase() === 'linkedin';
    } catch {
        return false;
    }
}

function countPageView(path: string, referrer: string, fromLinkedIn: boolean) {
    const body = JSON.stringify({ p: path, r: referrer, w: window.screen.width, ...(fromLinkedIn ? { s: 'linkedin' } : {}) });
    // sendBeacon survives the page being closed; fall back to fetch.
    const sent = navigator.sendBeacon?.('/api/hit', new Blob([body], { type: 'application/json' }));
    if (!sent) {
        fetch('/api/hit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
    }
}

/** Counts the initial page view and every client-side route change. */
export function usePageViews() {
    const location = useLocation();
    const firstView = useRef(true);

    useEffect(() => {
        const path = location.pathname;
        // The external referrer only applies to the first page of a visit.
        const first = firstView.current;
        const referrer = first ? document.referrer : '';
        firstView.current = false;
        if (shouldCount(path)) countPageView(path, referrer, first && cameFromLinkedIn());
    }, [location.pathname]);
}
