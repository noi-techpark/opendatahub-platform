import { defineConfig, devices } from '@playwright/test'

// Runs against the dev server (`pnpm dev`, port 5181), which talks to the local ecosystem's
// catalog API; DISCOVERY_URL points it at another deployment, such as discovery.localhost:8800.
// The `image` project (policy.spec.ts) checks what only the nginx image does, so it always runs
// against the image of the local ecosystem.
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
  projects: [
    {
      name: 'chromium',
      testIgnore: /policy\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'image',
      testMatch: /policy\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL:
          process.env.DISCOVERY_IMAGE_URL ?? 'http://discovery.localhost:8800',
      },
    },
  ],
})
