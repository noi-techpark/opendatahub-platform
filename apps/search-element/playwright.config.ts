import { defineConfig, devices } from '@playwright/test'

// Serves the built bundle and its demo page with `vite preview` (build first: `pnpm build`).
export default defineConfig({
  testDir: 'e2e',
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5184', trace: 'retain-on-failure' },
  webServer: {
    command: 'pnpm preview',
    url: 'http://localhost:5184/demo.html',
    reuseExistingServer: true,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
