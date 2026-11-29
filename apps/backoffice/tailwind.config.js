import preset from 'opendatahub-vue-design/tailwind-preset'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  // The design system and the shell ship their class names inside their component sources.
  content: [
    './index.html',
    './src/**/*.{vue,ts}',
    '../../packages/ui-shell/src/**/*.{vue,ts}',
    './node_modules/opendatahub-vue-design/dist/**/*.js',
  ],
}
