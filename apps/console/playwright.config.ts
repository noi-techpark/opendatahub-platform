import { defineConfig, devices } from '@playwright/test'

// Runs against the local ecosystem, where the console is served at console.localhost:8800
// (`make up`); CONSOLE_URL points it at another deployment.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: process.env.CONSOLE_URL ?? 'http://console.localhost:8800',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
