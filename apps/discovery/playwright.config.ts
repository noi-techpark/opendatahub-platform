import { defineConfig, devices } from '@playwright/test'

// Runs against the dev server (`pnpm dev`, port 5181), which talks to the local ecosystem's
// catalog API; DISCOVERY_URL points it at another deployment, such as discovery.localhost:8800.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // The dev server compiles each module on first request, so many workers at once start slowly.
  workers: 2,
  retries: 1,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: process.env.DISCOVERY_URL ?? 'http://localhost:5181',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
