import { defineConfig, devices } from '@playwright/test'

// Runs against the local ecosystem, where the console is served at console.localhost:8800
// (`make up`); CONSOLE_URL points it at another origin, such as the dev server
// (`CONSOLE_URL=http://localhost:5182 pnpm test:e2e --project=app`). The `image` project holds the
// checks of the nginx image, which the dev server does not serve.
const dashboardSpecs = /e2e\/dashboard[^/]*\.spec\.ts$/
const dashboardPhoneSpec = /e2e\/dashboard-phone\.spec\.ts$/

export default defineConfig({
  testDir: 'e2e',
  // One test at a time: the specs share personas whose dashboard, tokens and language they write,
  // so two at once overwrite each other's state.
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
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
      name: 'firefox',
      testMatch: dashboardSpecs,
      testIgnore: dashboardPhoneSpec,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      testMatch: dashboardSpecs,
      testIgnore: dashboardPhoneSpec,
      use: { ...devices['Desktop Safari'] },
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
