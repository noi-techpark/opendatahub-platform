import vue from '@vitejs/plugin-vue'
import { silentCheckPage } from '@opendatahub/auth/vite'
import { openDataHubConfig } from '@opendatahub/config/vite'
import { defineConfig } from 'vite'

// 5181 is the dev origin the realm's redirect URIs of `opendatahub-discovery` allow.
export default defineConfig({
  plugins: [vue(), openDataHubConfig(), silentCheckPage()],
  server: { port: 5181, strictPort: true },
  preview: { port: 5181, strictPort: true },
})
