import { defineConfig, devices } from '@playwright/test'

// Runs against the local ecosystem, where the console is served at console.localhost:8800
// (`make up`); CONSOLE_URL points it at another origin, such as the dev server
// (`CONSOLE_URL=http://localhost:5182 pnpm test:e2e --project=app`). The `image` project holds the
// checks of the nginx image, which the dev server does not serve.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Every spec signs in at the shared Keycloak, and the dev server sends its modules one by one;
  // with more workers, or other runs on the machine, requests are dropped and pages stay blank.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 2,
  // A page that never finishes loading, because the machine is shared, is tried once more.
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.CONSOLE_URL ?? 'http://console.localhost:8800',
    trace: 'retain-on-failure',
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'app',
      testIgnore: /image\.spec\.ts|dashboard-phone\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'phone',
      testMatch: /dashboard-phone\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 375, height: 812 },
        hasTouch: true,
      },
    },
    {
      name: 'image',
      testMatch: /image\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
