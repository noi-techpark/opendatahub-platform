import { defineConfig, devices } from '@playwright/test'

// Runs against a build served by `vite preview` on 5183, the dev origin the realm's redirect URIs
// allow, with the local ecosystem (`make up` in opendatahub-platform) and the catalog stack up and
// seeded. A build, not the dev server, so edits made while the specs run do not reload the page;
// `pnpm test:e2e` takes a lock, because only one server can hold the port.
// BACKOFFICE_URL points it at another deployment instead.
const baseURL = process.env.BACKOFFICE_URL ?? 'http://localhost:5183'
// The `image` project checks what only the nginx image does (CSP, 404s, robots.txt), so it always
// runs against the image of the local ecosystem.
const imageURL =
  process.env.BACKOFFICE_IMAGE_URL ?? 'http://backoffice.localhost:8800'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  // Chromium now and then fails a request with ERR_NETWORK_CHANGED when the host's network
  // interfaces change (containers coming and going); a page that was loading then stays unloaded.
  retries: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'en-GB',
    timezoneId: 'UTC',
    viewport: { width: 1440, height: 1100 },
    trace: 'retain-on-failure',
  },
  webServer: process.env.BACKOFFICE_URL
    ? undefined
    : {
        command: 'pnpm e2e:serve',
        url: baseURL,
        timeout: 240_000,
        reuseExistingServer: false,
      },
  projects: [
    {
      name: 'chromium',
      testIgnore: /image\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'image',
      testMatch: /image\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: imageURL },
    },
  ],
})
