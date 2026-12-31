// Shared by the tests. Every page here:
//   - records errors: exceptions, console errors, blocked or failed requests;
//   - never reaches the internet. /api/ calls and Google's captcha are answered
//     here, and anything else outside the site fails the test.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';

const BUILD = resolve(import.meta.dirname, '../../build');

/** Every page in the built sitemap. */
export const PAGES = [...readFileSync(resolve(BUILD, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);

/** Stands in for Google's captcha: a box that is ticked at once. */
const FAKE_CAPTCHA = `window.grecaptcha = {
  ready: (f) => f(),
  render: (el) => { el.innerHTML = '<div style="width:304px;height:78px">captcha</div>'; return 0; },
  getResponse: () => window.__captchaToken ?? 'test-token',
  reset: () => { window.__captchaResets = (window.__captchaResets ?? 0) + 1; },
};`;

const GOOGLE_HELPER = 'https://apis.google.com/js/';

export interface ApiCall {
  path: string;
  body: Record<string, unknown> | null;
}

interface Fixtures {
  /** What went wrong on the page so far. Checked after each test, unless emptied. */
  errors: string[];
  /** Calls the page made to /api/. */
  calls: ApiCall[];
  /** Skips the two-second intro on the home page. */
  skipIntro: boolean;
}

export const test = base.extend<Fixtures>({
  skipIntro: [true, { option: true }],
  calls: async ({}, use) => use([]),
  errors: async ({}, use) => {
    const errors: string[] = [];
    await use(errors);
    expect(errors, 'errors on the page').toEqual([]);
  },
  page: async ({ page, baseURL, errors, calls, skipIntro }, use) => {
    page.on('pageerror', (e) => errors.push(`exception: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && !m.location().url.startsWith(GOOGLE_HELPER) && errors.push(`console: ${m.text()}`));
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/') && url.origin === baseURL) {
        let body = null;
        try {
          body = route.request().postDataJSON();
        } catch {
          // not JSON
        }
        calls.push({ path: url.pathname, body });
        return route.fulfill({ status: 204 });
      }
      if (url.pathname === '/recaptcha/api.js') return route.fulfill({ contentType: 'text/javascript', body: FAKE_CAPTCHA });
      // Google's sign-in helper, which phones load ahead of a sign-in.
      if (url.href.startsWith(GOOGLE_HELPER)) return route.abort();
      if (url.origin === baseURL || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
      errors.push(`request outside the site: ${url.origin}${url.pathname}`);
      return route.abort();
    });
    if (skipIntro) await page.addInitScript(() => sessionStorage.setItem('introSeen', '1'));
    await use(page);
  },
});

/** Opens a page and waits until the app has drawn it. */
export async function open(page: Page, path: string) {
  const res = await page.goto(path);
  await expect(page.locator('#root > [data-prerendered]')).toHaveCount(0);
  await expect(page.locator('#main-content h1, header h1').first()).toBeAttached();
  return res;
}

export { expect };
