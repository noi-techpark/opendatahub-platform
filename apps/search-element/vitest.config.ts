import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  define: {
    __SEARCH_DEFAULT_API_URL__: JSON.stringify(
      'https://catalog.default.example',
    ),
    __SEARCH_DEFAULT_DISCOVERY_URL__: JSON.stringify(
      'https://discovery.default.example',
    ),
  },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts', 'build-defaults.test.ts'],
  },
})
