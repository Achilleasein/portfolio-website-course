import type { Page } from '@playwright/test';
import { test, expect, open } from './fixtures';

const answer = (page: Page, path: string, status: number, body: object) =>
  page.route(`**${path}`, (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));

async function fill(page: Page) {
  await page.getByLabel('Name').fill('Ada Lovelace');
  await page.getByLabel('Email', { exact: true }).fill('ada@example.org');
  await page.getByRole('textbox', { name: 'Message' }).fill('Hello, this is a test message.');
}
const send = (page: Page) => page.getByRole('button', { name: 'Send message' }).click();

test('the contact form sends what was typed, once', async ({ page }) => {
  const bodies: unknown[] = [];
  await page.route('**/api/contact', (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await open(page, '/contact');
  await fill(page);
  await send(page);
  await expect(page.getByRole('heading', { name: 'Message sent' })).toBeVisible();
  expect(bodies).toEqual([
    { name: 'Ada Lovelace', email: 'ada@example.org', message: 'Hello, this is a test message.', website: '', token: 'test-token' },
  ]);
});

for (const [error, status, text] of [
  ['captcha-failed', 403, /captcha check failed/],
  ['rate-limited', 429, /try again a bit later/],
  ['send-failed', 502, /wasn't sent/],
] as const) {
  test(`the contact form explains "${error}" and keeps the message`, async ({ page, errors }) => {
    await answer(page, '/api/contact', status, { error });
    await open(page, '/contact');
    await fill(page);
    await send(page);
    await expect(page.getByRole('alert')).toHaveText(text);
    await expect(page.getByRole('textbox', { name: 'Message' })).toHaveValue('Hello, this is a test message.');
    expect(await page.evaluate(() => (window as unknown as { __captchaResets: number }).__captchaResets)).toBe(1);
    errors.length = 0; // the browser logs the failed request
  });
}

test('the contact form asks for the captcha before sending', async ({ page, calls }) => {
  await open(page, '/contact');
  await page.evaluate(() => Object.assign(window, { __captchaToken: '' }));
  await fill(page);
  await send(page);
  await expect(page.getByRole('alert')).toHaveText(/tick the/);
  expect(calls.filter((c) => c.path === '/api/contact')).toEqual([]);
});

test('people never see the hidden field that catches bots', async ({ page }) => {
  await open(page, '/contact');
  await expect(page.locator('#cf-website')).not.toBeInViewport();
  await expect(page.locator('#cf-website')).toHaveAttribute('tabindex', '-1');
});

test('the CV downloads under its name', async ({ page }) => {
  await page.route('**/api/cv', (route) => route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.7 test' }));
  await open(page, '/cv');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CV' }).click();
  expect((await download).suggestedFilename()).toBe('Your_Name_CV.pdf');
  await expect(page.getByRole('button', { name: 'Download CV' })).toBeEnabled();
});

test('a failed CV download says so', async ({ page, errors }) => {
  await answer(page, '/api/cv', 502, { error: 'verification-unavailable' });
  await open(page, '/cv');
  await page.getByRole('button', { name: 'Download CV' }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be downloaded/);
  errors.length = 0;
});
