import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'happy-dom',
    // A store widget's frame would load its host page from the network; tests never go there.
    environmentOptions: {
      happyDOM: {
        settings: { navigation: { disableChildFrameNavigation: true } },
      },
    },
    include: ['src/**/*.test.ts'],
    setupFiles: ['./test/touch-screen.ts', './test/store-widgets.ts'],
  },
})
