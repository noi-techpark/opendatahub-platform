import { defineConfig, devices } from '@playwright/test'

// Serves the built bundle and its demo page with `vite preview` (build first: `pnpm build`).
const port = process.env.PREVIEW_PORT ?? '5184'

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
