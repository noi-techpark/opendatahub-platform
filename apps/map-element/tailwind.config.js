import preset from '@odh/design-system/tailwind-preset'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  // The design system ships its class names inside its component sources.
  content: [
    './src/**/*.{vue,ts}',
    './node_modules/@odh/design-system/dist/**/*.js',
  ],
}
