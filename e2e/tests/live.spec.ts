// A deployed site in a real browser, read-only. tools/smoke-test.mjs reads the
// HTML; this also runs the JavaScript, so a release whose script crashes is
// rolled back instead of leaving visitors with an empty page.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('introSeen', '1'));
  await page.route('**/*', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
});

for (const [path, selector] of [
  ['/', '#experience'],
  ['/cv', '#download-cv-button'],
  ['/articles', '.article-card-link'],
  ['/projects', '.project-card'],
  ['/contact', '#cf-message'],
  ['/dashboard', '.db-signin button'],
]) {
  test(`${path} works`, async ({ page, baseURL }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => r.status() >= 400 && r.url().startsWith(baseURL!) && errors.push(`${r.status()} ${r.url()}`));
    page.on('console', (m) => /Content Security Policy/.test(m.text()) && !/recaptcha|gstatic/.test(m.text()) && errors.push(m.text()));
    await page.goto(path);
    await expect(page.locator('#root > [data-prerendered]')).toHaveCount(0);
    await expect(page.locator(selector).first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('the menu works', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await expect(page.locator('.project-card').first()).toBeVisible();
});
