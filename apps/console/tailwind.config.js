import preset from '@odh/design-system/tailwind-preset'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  // The design system and the shell ship their class names inside their component sources.
  content: [
    './index.html',
    './src/**/*.{vue,ts}',
    '../../packages/ui-shell/src/**/*.{vue,ts}',
    './node_modules/@odh/design-system/dist/**/*.js',
  ],
}
