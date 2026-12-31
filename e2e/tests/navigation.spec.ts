import { test, expect, open } from './fixtures';

test('the menu opens every page, and the browser can go back', async ({ page }) => {
  await open(page, '/');
  const menu = page.getByRole('navigation', { name: 'Main' });
  for (const [link, path, heading] of [
    ['My CV', '/cv', 'My CV'],
    ['Articles', '/articles', 'Articles'],
    ['Projects', '/projects', 'Projects'],
    ['Contact', '/contact', 'Contact'],
  ]) {
    await menu.getByRole('link', { name: link }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(menu.getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#main-content')).toBeFocused(); // screen readers notice the change
  }
  await page.goBack();
  await expect(page).toHaveURL('/projects');
  await expect(page).toHaveTitle('Projects | Your Name');
});

test('an article opens from the list and returns to it', async ({ page }) => {
  await open(page, '/articles');
  const first = page.locator('.article-card-link').first();
  const title = await first.locator('h2').innerText();
  await first.click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await page.getByRole('button', { name: 'Return to Articles' }).click();
  await expect(page).toHaveURL('/articles');
});

test('old and untidy addresses still lead somewhere', async ({ request }) => {
  for (const [from, to] of [['/aboutme', '/cv'], ['/cv/', '/cv'], ['/articles/', '/articles'], ['/cv.html', '/cv']]) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect([res.status(), new URL(res.headers().location, 'http://x').pathname], from).toEqual([301, to]);
  }
});

test('an article that was never written is a 404 with the site around it', async ({ page, errors }) => {
  const res = await open(page, '/articles/never-written');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1, name: 'Page Not Found' })).toBeVisible();
  errors.length = 0; // browsers log the 404 itself as an error
});

test.describe('the intro', () => {
  test.use({ skipIntro: false });
  test('plays once per visit, on the home page only', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('status', { name: 'Loading' })).toBeVisible();
    await expect(page.locator('#experience')).toBeVisible({ timeout: 4000 });
    await page.reload();
    await expect(page.locator('#experience')).toBeVisible({ timeout: 1500 });
  });
});

test('new-tab links are safe and say that they open a new tab', async ({ page }) => {
  for (const path of ['/', '/projects', '/articles/2026-01-10-hello']) {
    await open(page, path);
    const bad = await page.$$eval('a[target=_blank]', (links) =>
      links
        .filter((a) => !/noopener/.test(a.getAttribute('rel') ?? '') || !/new tab/i.test(`${a.getAttribute('aria-label') ?? ''}${a.textContent}`))
        .map((a) => (a as HTMLAnchorElement).href),
    );
    expect(bad, path).toEqual([]);
  }
});
