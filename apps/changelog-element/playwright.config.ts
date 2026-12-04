import { defineConfig, devices } from '@playwright/test'

// Serves the built bundle and its demo page with `vite preview` (build first: `pnpm build`). The
// catalog is answered by the specs, never by the network.
const port = process.env.PREVIEW_PORT ?? '5186'

export default defineConfig({
  testDir: 'e2e',
  reporter: [['list']],
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  webServer: {
    command: `pnpm preview --port ${port}`,
    url: `http://localhost:${port}/demo.html`,
    reuseExistingServer: false,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
