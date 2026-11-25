import { defineConfig, devices } from '@playwright/test'

// Runs against the local ecosystem, where discovery is served at discovery.localhost:8800
// (`make up`); DISCOVERY_URL points it at another origin, such as the dev server
// (`DISCOVERY_URL=http://localhost:5181`, which the `image` project ignores). The `image` project
// (policy.spec.ts) checks what only the nginx image does, so it always runs against the image.
const baseURL = process.env.DISCOVERY_URL ?? 'http://discovery.localhost:8800'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // The dev server compiles each module on first request, so many workers at once start slowly.
  workers: 2,
  retries: 1,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL,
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
