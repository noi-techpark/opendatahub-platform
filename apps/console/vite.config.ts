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
  let stripped = false
  return {
    name: 'without-injected-grid-style',
    apply: 'build',
    enforce: 'pre',
    buildEnd() {
      // A library that moved its entry file would pass every check above by never being seen.
      if (!stripped) {
        throw new Error(
          'The grid-layout-plus entry was never transformed: update vite.config.ts, or its injected stylesheet is back.',
        )
      }
    },
    transform(code, id) {
      if (!/grid-layout-plus\/es\/index\.mjs$/.test(id)) return
      if (!injection.test(code)) {
        throw new Error(
          'grid-layout-plus no longer starts with its injected stylesheet: update vite.config.ts and src/assets/grid-layout.css.',
        )
      }
      stripped = true
      return { code: code.replace(injection, ''), map: null }
    },
  }
}

// The widget host's script (docs/adr/0001) is an entry of its own, next to its page in
// public/widget-host/: that page has an opaque origin and loads it from there, where nginx serves
// it with CORS. It imports nothing of the console, so no chunk of the app is shared with it.
const widgetHost = 'widget-host'

// 5182 is the dev origin the realm's redirect URIs of `opendatahub-console` allow.
export default defineConfig({
  plugins: [vue(), openDataHubConfig(), withoutInjectedGridStyle()],
  build: {
    rollupOptions: {
      input: {
        index: 'index.html',
        [widgetHost]: 'src/widget-host/main.ts',
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === widgetHost
            ? `${widgetHost}/host.js`
            : 'assets/[name]-[hash].js',
      },
    },
  },
  server: { port: 5182, strictPort: true },
  preview: { port: 5182, strictPort: true },
})
