// Read-only checks of a deployed site in a real browser. The deploy workflows
// run them after tools/smoke-test.mjs; the live one rolls back if they fail.
//
//   BASE_URL=https://example.com npm --prefix e2e run test:live
//
// Nothing is counted or sent: automated browsers aren't counted, and the tests
// stop every POST themselves.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: 'live.spec.ts',
  timeout: 30_000,
  fullyParallel: true,
  // Over a real network, so a lost packet mustn't roll back a good release.
  retries: 2,
  workers: 4,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  use: { baseURL: process.env.BASE_URL ?? 'https://example.com', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], contextOptions: { reducedMotion: 'reduce' } } },
    { name: 'phone', use: { ...devices['Pixel 7'], contextOptions: { reducedMotion: 'reduce' } } },
  ],
});
