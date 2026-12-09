export { failureMessage } from './auth/failure-message.ts'
export { connectLocale, type LocaleConnection } from './locale/connect.ts'
export { useLocaleSync } from './locale/use-locale-sync.ts'
export { default as AuthCallbackPage } from './pages/AuthCallbackPage.vue'
export { default as ErrorPage } from './pages/ErrorPage.vue'
export { default as NotFoundPage } from './pages/NotFoundPage.vue'
export { default as RegisterPage } from './pages/RegisterPage.vue'
export { default as SignInGate } from './pages/SignInGate.vue'
export { default as SignInRequiredPage } from './pages/SignInRequiredPage.vue'
export {
  createAppSession,
  type AppSessionOptions,
} from './session/create-app-session.ts'
export { mailtoHref } from './mailto.ts'
export { default as AppShell } from './shell/AppShell.vue'
export { default as HelpLinks } from './shell/HelpLinks.vue'
export { useDisplayName } from './shell/use-display-name.ts'
export { useSiteNav } from './shell/use-site-nav.ts'
export {
  appTourPlugin,
  tourAltTexts,
  tourExploreStep,
  tourKeys,
  tourOpenerText,
  tourStepTexts,
  useAppTour,
  type AppTour,
  type AppTourOptions,
  type TourApp,
  type TourEntry,
} from './tour/app-tour.ts'
export { default as TourPrompt } from './tour/TourPrompt.vue'
export {
  whatsNewCrossings,
  whatsNewEntry,
  whatsNewLink,
  whatsNewParts,
  whatsNewTourId,
} from './tour/whats-new.ts'
