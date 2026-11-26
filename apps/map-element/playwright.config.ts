import { defineConfig, devices } from '@playwright/test'

// Serves the built bundle and its demo page with `vite preview` (build first: `pnpm build`). The
// catalog, the tiles, the base map and the feeds are answered by the specs, never by the network.
const port = process.env.PREVIEW_PORT ?? '5185'

export default defineConfig({
  testDir: 'e2e',
  reporter: [['list']],
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  webServer: {
    command: `pnpm preview --port ${port}`,
    url: `http://localhost:${port}/demo.html`,
    reuseExistingServer: true,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
