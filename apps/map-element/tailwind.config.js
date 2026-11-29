import preset from 'opendatahub-vue-design/tailwind-preset'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  // The design system ships its class names inside its component sources.
  content: [
    './src/**/*.{vue,ts}',
    './node_modules/opendatahub-vue-design/dist/**/*.js',
  ],
}
