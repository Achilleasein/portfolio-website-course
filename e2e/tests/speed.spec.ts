// Speed, on a slow phone connection. Times vary with the machine, so their
// limits are loose; how far the page jumps doesn't, so that one is strict.
// Download sizes are checked exactly in tools/check-build.mjs.
import { test, expect } from './fixtures';

test.use({ contextOptions: { reducedMotion: 'no-preference' } }); // as most visitors see it

for (const path of ['/', '/cv', '/articles', '/projects', '/contact']) {
  test(`${path} is quick and doesn't jump @chromium`, async ({ page, context }) => {
    await page.addInitScript(() => {
      const seen = Object.assign(window, { __cls: 0, __lcp: 0 });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) seen.__cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) seen.__lcp = e.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
    await page.goto(path);
    await page.waitForTimeout(2500);
    const seen = await page.evaluate(() => { const w = window as unknown as { __cls: number; __lcp: number }; return { cls: w.__cls, lcp: w.__lcp }; });
    expect(seen.cls, 'layout shift (good: under 0.1)').toBeLessThan(0.1);
    expect(seen.lcp, 'main content drawn, ms (good: under 2500)').toBeLessThan(2500);
  });
}
