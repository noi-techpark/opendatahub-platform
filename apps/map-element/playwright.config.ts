import { defineConfig, devices } from '@playwright/test'

// Serves the built bundle and its demo page with `vite preview` (build first: `pnpm build`). The
// catalog, the tiles, the base map and the feeds are answered by the specs, never by the network.
export default defineConfig({
  testDir: 'e2e',
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5185', trace: 'retain-on-failure' },
  webServer: {
    command: 'pnpm preview',
    url: 'http://localhost:5185/demo.html',
    reuseExistingServer: true,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
