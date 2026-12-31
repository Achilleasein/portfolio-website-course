// What a visitor sees when something breaks. Each of these once left an empty
// screen or a page that hammered the server.
import { test, expect, open } from './fixtures';

test('a tab left open during a release gets the new version', async ({ page, errors }) => {
  await open(page, '/');
  let served = 0;
  // The first request finds the file gone, as after a release.
  await page.route(/\/assets\/Projects-.*\.js$/, (route) => (served++ === 0 ? route.fulfill({ status: 404, body: '' }) : route.fallback()));
  await page.getByRole('link', { name: 'Projects', exact: true }).click();
  await expect(page.locator('.project-card').first()).toBeVisible();
  await expect(page).toHaveURL('/projects');
  errors.length = 0;
});

test('a page that keeps failing explains itself, and never reloads in a loop', async ({ page, errors }) => {
  let loads = 0;
  page.on('load', () => loads++);
  await page.route(/\/assets\/Projects-.*\.js$/, (route) => route.fulfill({ status: 404, body: '' }));
  await open(page, '/');
  await page.getByRole('link', { name: 'Projects', exact: true }).click();
  await expect(page.getByRole('heading', { name: "This page didn't load" })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Load again' })).toBeVisible();
  await page.waitForTimeout(1000);
  expect(loads).toBeLessThanOrEqual(2);
  errors.length = 0;
});

test('the content still appears when the main script is missing', async ({ page, errors }) => {
  await page.route(/\/assets\/index-.*\.js$/, (route) => route.abort());
  await page.goto('/cv');
  await expect(page.locator('#about')).toBeVisible({ timeout: 8000 });
  errors.length = 0;
});

test('a blocked captcha offers another way to get in touch', async ({ page, errors }) => {
  await page.route(/recaptcha/, (route) => route.abort());
  await open(page, '/contact');
  await expect(page.getByText("The captcha couldn't load")).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send message' })).toBeDisabled();
  await expect(page.getByRole('link', { name: /message me on LinkedIn/ })).toBeVisible();
  errors.length = 0;
});
