// Tests the built site (../build) in real browsers, before anything is
// deployed. It's served by the Firebase Hosting emulator, so clean URLs,
// redirects, 404s and the security headers in firebase.json are the real ones.
// The project name starts with "demo-", so the emulator never talks to the
// live project; every /api/ call is answered by the tests (tests/fixtures.ts).
import { defineConfig, devices } from '@playwright/test';

const PORT = 5002; // "emulators" in firebase.json
const reduced = { contextOptions: { reducedMotion: 'reduce' as const } };

export default defineConfig({
  testDir: './tests',
  testIgnore: 'live.spec.ts',
  timeout: 20_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // One retry in CI only, and a test that needed it is reported as flaky.
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 3 : 4,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...reduced } },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 740 }, ...reduced } },
    { name: 'safari', use: { ...devices['iPhone 14'], ...reduced }, grepInvert: /@chromium/ },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], ...reduced }, grepInvert: /@chromium/ },
  ],
  webServer: {
    command: 'npx firebase emulators:start --only hosting --project demo-site',
    cwd: '..',
    url: `http://127.0.0.1:${PORT}/robots.txt`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
