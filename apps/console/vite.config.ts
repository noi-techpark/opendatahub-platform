import vue from '@vitejs/plugin-vue'
import { openDataHubConfig } from '@opendatahub/config/vite'
import { defineConfig } from 'vite'

// 5182 is the dev origin the realm's redirect URIs of `opendatahub-console` allow.
export default defineConfig({
  plugins: [vue(), openDataHubConfig()],
  server: { port: 5182, strictPort: true },
  preview: { port: 5182, strictPort: true },
})
