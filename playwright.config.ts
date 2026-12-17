import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  // This dev machine is slow (6 GB RAM, Docker): a freshly started server loads each page's code
  // on its first visit, which can take more than the default 5s for the first sign-up of a run.
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
    // Fail a stuck click/fill on its own line instead of at the whole-test timeout.
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    // Mobile first: crews and sales reps are on phones.
    // 375px wide: the narrowest phone we support (CLAUDE.md).
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 375, height: 740 } } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    // Test a production build: no on-demand compiling, and it matches what we deploy.
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
