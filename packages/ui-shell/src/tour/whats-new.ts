import type { TourLink } from 'opendatahub-vue-design'
import type { TourEntry } from './app-tour.ts'

/** The tour every app of the platform declares its own steps of. */
export const whatsNewTourId = 'whats-new'

/** The journey's stops across discovery, the console and the Databrowser, for "Part n of 14". */
export const whatsNewParts = 14

/** "What's new" starts on discovery's home page, in every app. */
export const whatsNewEntry: TourEntry = {
  tour: whatsNewTourId,
  app: 'discovery',
  step: 'intro',
  url: '/',
}

/**
 * The steps where "What's new" crosses between discovery and the console, with their addresses. A
 * link to the other app is built from here, and each app's test checks that it has these steps at
 * these addresses, so the two declarations cannot drift apart.
 */
export const whatsNewCrossings = {
  discovery: {
    'get-data-token': '/datasets/sta-public-transport.gtfs-static/get-data',
    'gtfs-open-databrowser': '/datasets/sta-public-transport.gtfs-static',
  },
  console: {
    'token-sign-in': '/credentials/new',
    'console-to-dataset': '/',
  },
} as const

type Crossings = typeof whatsNewCrossings

/** The link to a crossing step of the other app, for a step's `next`, `previous` or `skipPart`. */
export function whatsNewLink<App extends keyof Crossings>(
  app: App,
  step: keyof Crossings[App] & string,
): TourLink {
  return { app, step, url: whatsNewCrossings[app][step] as string }
}
