import vue from '@vitejs/plugin-vue'
import { openDataHubConfig } from '@opendatahub/config/vite'
import { defineConfig, type Plugin } from 'vite'

// grid-layout-plus ships its stylesheet as a <style> element created at run time, which the
// console's Content-Security-Policy refuses. Its rules live in src/assets/grid-layout.css instead,
// and this removes the injection. It fails the build if the library's file changes shape, so an
// upgrade is noticed rather than silently unstyled.
function withoutInjectedGridStyle(): Plugin {
  const injection =
    /^\(function\(\)\{"use strict";try\{if\(typeof document<"u"\)\{var e=document\.createElement\("style"\);.*?document\.head\.appendChild\(e\)\}\}catch\(r\)\{console\.error\("vite-plugin-css-injected-by-js",r\)\}\}\)\(\);/s
  return {
    name: 'without-injected-grid-style',
    enforce: 'pre',
    transform(code, id) {
      if (!/grid-layout-plus\/es\/index\.mjs$/.test(id)) return
      if (!injection.test(code)) {
        throw new Error(
          'grid-layout-plus no longer starts with its injected stylesheet: update vite.config.ts and src/assets/grid-layout.css.',
        )
      }
      return { code: code.replace(injection, ''), map: null }
    },
  }
}

// 5182 is the dev origin the realm's redirect URIs of `opendatahub-console` allow.
export default defineConfig({
  plugins: [vue(), openDataHubConfig(), withoutInjectedGridStyle()],
  server: { port: 5182, strictPort: true },
  preview: { port: 5182, strictPort: true },
})
