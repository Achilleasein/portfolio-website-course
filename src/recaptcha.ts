// recaptcha.ts
//
// Shared reCAPTCHA v2 checkbox widget for the CV download and the contact
// form. The Google script (~350 KB) is loaded only when a page that needs it
// is opened, never from index.html. Tokens are verified server-side by the
// Cloud Functions (functions/src/recaptcha.ts).
//
// Some company networks and content filters block www.google.com/recaptcha.
// Google serves the same widget from www.recaptcha.net for that case, so that
// is tried second. If neither loads, the hook reports 'failed' and the page
// offers another way to get in touch instead of a button that does nothing.
import { useCallback, useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    grecaptcha?: {
      getResponse: (widgetId?: number) => string;
      reset: (widgetId?: number) => void;
      render: (element: string | HTMLElement, params: object) => number;
      ready: (callback: () => void) => void;
    };
  }
}

// VITE_RECAPTCHA_SITE_KEY lets local emulator runs use Google's public test key.
const SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY || 'YOUR_RECAPTCHA_SITE_KEY';

// Keep in sync with the Content-Security-Policy in firebase.json.
const SCRIPT_SOURCES = [
  'https://www.google.com/recaptcha/api.js?render=explicit',
  'https://www.recaptcha.net/recaptcha/api.js?render=explicit',
];
const SCRIPT_TIMEOUT_MS = 6000; // per source: a filtered request can hang instead of failing
const WIDGET_TIMEOUT_MS = 12000; // overall, until the checkbox is on screen

export type RecaptchaStatus = 'loading' | 'ready' | 'failed';

function injectScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error(`Could not load ${src}`));
    };
    const timer = setTimeout(fail, SCRIPT_TIMEOUT_MS);
    script.onerror = fail;
    script.onload = () => {
      // A filter can answer with its own block page, which "loads" but
      // doesn't define grecaptcha.
      if (window.grecaptcha) {
        clearTimeout(timer);
        resolve();
      } else {
        fail();
      }
    };
    document.head.appendChild(script);
  });
}

let loading: Promise<void> | null = null;

/** Loads the reCAPTCHA script once per page load, trying each source in turn. */
function loadRecaptcha(): Promise<void> {
  if (window.grecaptcha) return Promise.resolve();
  if (!loading) {
    loading = (async () => {
      for (const src of SCRIPT_SOURCES) {
        try {
          await injectScript(src);
          return;
        } catch {
          // try the next source
        }
      }
      throw new Error('reCAPTCHA could not be loaded from any source');
    })();
    // Let a later visit to the page try again (e.g. after switching networks).
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

/**
 * Renders a reCAPTCHA checkbox into the returned ref and gives access to it.
 * Widget ids keep counting up when a page is revisited, and the calls without
 * an id use the first widget ever rendered, so the current id is always passed.
 */
export function useRecaptcha() {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<number | undefined>(undefined);
  const [status, setStatus] = useState<RecaptchaStatus>('loading');

  useEffect(() => {
    let cancelled = false;
    // The script can load while its widget code (from www.gstatic.com) is
    // blocked, in which case ready() never fires.
    const timer = setTimeout(() => {
      if (!cancelled && widgetIdRef.current === undefined) setStatus('failed');
    }, WIDGET_TIMEOUT_MS);

    loadRecaptcha()
      .then(() => {
        const grecaptcha = window.grecaptcha;
        if (cancelled || !grecaptcha) return;
        // The script defines `grecaptcha` before `render` is usable; wait for it.
        grecaptcha.ready(() => {
          const container = containerRef.current;
          // Guard against double render (React StrictMode runs effects twice in dev).
          if (cancelled || !container || container.hasChildNodes()) return;
          widgetIdRef.current = grecaptcha.render(container, {
            sitekey: SITE_KEY,
            // The normal widget is a fixed 304px wide; use the compact one on
            // very narrow phones. Measure the wrapper: the container shrinks to fit.
            size: (container.parentElement ?? container).clientWidth < 304 ? 'compact' : 'normal',
            // Dark widget so it blends with the cards.
            theme: 'dark',
          });
          setStatus('ready');
        });
      })
      .catch(() => {
        if (!cancelled) setStatus('failed');
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const getToken = useCallback(() => window.grecaptcha?.getResponse(widgetIdRef.current) ?? '', []);
  // Tokens are single-use, so reset after every attempt.
  const reset = useCallback(() => window.grecaptcha?.reset(widgetIdRef.current), []);

  return { containerRef, getToken, reset, status };
}
