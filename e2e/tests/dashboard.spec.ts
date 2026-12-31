// The private dashboard, with a made-up sign-in and made-up answers. Whether the
// real server lets anyone in is tested in ../emulator/functions.test.mjs.
import type { Page } from '@playwright/test';
import { test, expect, open } from './fixtures';

const API_KEY = 'YOUR_FIREBASE_API_KEY'; // public, in firebaseClient.ts
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

async function signedIn(page: Page, { email = 'owner@example.com', hoursAgo = 1 } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: 'u1', user_id: 'u1', email, email_verified: true, auth_time: now - hoursAgo * 3600, iat: now, exp: now + 3600 };
  const user = {
    uid: 'u1', email, emailVerified: true, isAnonymous: false, providerData: [], apiKey: API_KEY, appName: '[DEFAULT]',
    createdAt: '1700000000000', lastLoginAt: '1700000000000',
    stsTokenManager: { refreshToken: 'r', accessToken: `${b64({ alg: 'none' })}.${b64(claims)}.x`, expirationTime: (now + 3600) * 1000 },
  };
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key, value), [`firebase:authUser:${API_KEY}:[DEFAULT]`, JSON.stringify(user)]);
  await page.route('https://identitytoolkit.googleapis.com/**', (route) =>
    route.fulfill({ json: { users: [{ localId: 'u1', email, emailVerified: true, providerUserInfo: [] }] } }),
  );
}

const stats = { days: 30, from: '2026-12-01', stats: [{ date: '2026-12-02', views: 1234, pages: { '/cv': 1234 } }], extra: [] };

test('shows nothing but a sign-in button to a stranger', async ({ page, calls }) => {
  await open(page, '/dashboard');
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  expect(calls).toEqual([]);
});

test('shows the numbers to the owner', async ({ page }) => {
  await signedIn(page);
  await page.route('**/api/admin/stats*', (route) => route.fulfill({ json: stats }));
  await open(page, '/dashboard');
  await expect(page.locator('.db-tile-hero .db-tile-value')).toHaveText('1,234');
});

test('a sign-in older than 12 hours is ended without asking the server', async ({ page, calls }) => {
  await signedIn(page, { hoursAgo: 13 });
  await open(page, '/dashboard');
  await expect(page.getByRole('alert')).toHaveText(/a sign-in lasts 12 hours/);
  expect(calls).toEqual([]);
});

test('a handbook that fails is asked for once, then again only on request', async ({ page, errors }) => {
  let asked = 0;
  await signedIn(page);
  await page.route('**/api/admin/stats*', (route) => route.fulfill({ json: stats }));
  await page.route('**/api/admin/docs', (route) => {
    asked++;
    return asked < 2 ? route.fulfill({ status: 429, json: {} }) : route.fulfill({ contentType: 'text/markdown', body: '# Operations handbook' });
  });
  await open(page, '/dashboard');
  await page.getByRole('button', { name: 'Handbook' }).click();
  await expect(page.getByRole('alert')).toHaveText(/couldn't be loaded/);
  await page.waitForTimeout(1500); // it used to send hundreds in this time
  expect(asked).toBe(1);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Operations handbook' })).toBeVisible();
  expect(asked).toBe(2);
  errors.length = 0;
});
