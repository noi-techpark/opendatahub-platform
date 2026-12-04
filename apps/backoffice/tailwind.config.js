import preset from 'opendatahub-vue-design/tailwind-preset'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  // The design system, the shell and the catalog's provider profile and changelog components ship their class names in their sources.
  content: [
    './index.html',
    './src/**/*.{vue,ts}',
    '../../packages/ui-shell/src/**/*.{vue,ts}',
    '../../packages/catalog-ui/src/vue/**/*.{ts,vue}',
    './node_modules/opendatahub-vue-design/dist/**/*.js',
  ],
}
