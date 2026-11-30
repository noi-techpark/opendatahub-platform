import preset from 'opendatahub-vue-design/tailwind-preset'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  // Only what the chart draws: the design system ships each component's class names in its own file.
  content: [
    './src/vue/**/*.ts',
    './node_modules/opendatahub-vue-design/dist/components/data-display/SeriesChart/**/*.js',
    './node_modules/opendatahub-vue-design/dist/utils/classes.js',
  ],
}
