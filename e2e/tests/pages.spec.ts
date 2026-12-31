// Every page in the sitemap, and the 404 page: it loads without errors, its
// content is there, it fits the screen and it's accessible.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, open, PAGES } from './fixtures';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

for (const path of [...PAGES, '/no-such-page', '/dashboard']) {
  test.describe(path, () => {
    test('loads, fits the screen and is accessible', async ({ page, errors }) => {
      const res = await open(page, path);
      if (path === '/no-such-page') {
        expect(res?.status()).toBe(404);
        errors.length = 0; // browsers log the 404 itself as an error
      } else expect(res?.status()).toBe(200);

      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page).toHaveTitle(/Your Name/);
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(sideways, 'pixels wider than the screen').toBeLessThanOrEqual(0);

      // Pictures load when they come into view.
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      await expect
        .poll(() => page.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src)))
        .toEqual([]);

      const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
    });
  });
}

for (const path of [...PAGES, '/no-such-page']) {
  test(`${path} is readable without JavaScript`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto(path);
    const main = page.locator('#main-content');
    await expect(main).toBeVisible();
    // The home page once had only its menu and footer here.
    expect((await main.innerText()).trim().length).toBeGreaterThan(path === '/' ? 500 : 60);
    await context.close();
  });
}
