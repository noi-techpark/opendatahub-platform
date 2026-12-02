import { defineConfig } from 'vite'

// The widget host's script (docs/adr/0001), built on its own after the app: one file with
// everything it uses bundled in and no import, so no chunk of the console is loaded by the page,
// whose policy allows that one file. Its page and stylesheet come from public/widget-host/.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/widget-host',
    emptyOutDir: false,
    modulePreload: false,
    rollupOptions: {
      input: 'src/widget-host/main.ts',
      output: { entryFileNames: 'host.js', inlineDynamicImports: true },
    },
  },
})
