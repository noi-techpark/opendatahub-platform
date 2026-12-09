import content from 'opendatahub-vue-design/tailwind-content'
import preset from 'opendatahub-vue-design/tailwind-preset'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  // Only what the chart draws, as the design system lists it, so a part the chart starts using is not left unstyled.
  content: ['./src/vue/**/*.ts', ...content.charts],
}
