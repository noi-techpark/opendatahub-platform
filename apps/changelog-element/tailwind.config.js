import preset from 'opendatahub-vue-design/tailwind-preset'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  // The design system and the catalog's changelog components ship their class names in their sources.
  content: [
    './src/**/*.{vue,ts}',
    '../../packages/catalog-ui/src/vue/changelog/**/*.{vue,ts}',
    '../../packages/catalog-ui/src/vue/profile.ts',
    './node_modules/opendatahub-vue-design/dist/**/*.js',
  ],
}
