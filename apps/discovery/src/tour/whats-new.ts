import {
  advanceOnElement,
  advanceOnUrl,
  defineTour,
  type TourContext,
} from 'opendatahub-vue-design'
import {
  tourAltText,
  tourOpenerText,
  tourStepTexts,
  type TourEntry,
} from '@opendatahub/ui-shell'

/** The journey's stops across discovery, the console and the Databrowser, for "Part n of 14". */
const parts = 14

const accommodation = '/datasets/accommodation.lts'
const transport = '/collections/sta-public-transport'
const gtfs = '/datasets/sta-public-transport.gtfs-static'

const onPath = (path: string) => (url: URL) => url.pathname === path
const underPath = (path: string) => (url: URL) =>
  url.pathname === path || url.pathname.startsWith(`${path}/`)
const tab = (selector: string) => `[data-tour="${selector}"]`

/** Discovery's steps of "What's new" (docs/tour-whats-new.html, parts 1 to 4 and 7 to 8). */
export const whatsNew = defineTour({
  id: 'whats-new',
  parts,
  steps: [
    { id: 'intro', part: 1, url: '/', ...tourStepTexts('intro') },
    {
      id: 'home-category',
      part: 1,
      url: '/',
      target: tab('filter-category-tourism'),
      opener: tab('filters-open'),
      openerText: tourOpenerText('filters-open'),
      ...tourStepTexts('home-category'),
      advanceOn: advanceOnUrl((url) =>
        url.searchParams.getAll('category').includes('tourism'),
      ),
    },
    {
      // Exists on a phone only, while the filter drawer is open.
      id: 'home-category-apply',
      part: 1,
      url: '/?category=tourism',
      target: `${tab('filters-drawer')} ${tab('filters-apply')}`,
      ...tourStepTexts('home-category-apply'),
      skipIf: () => document.querySelector(tab('filters-drawer')) === null,
      advanceOn: advanceOnElement(
        tab('filters-open'),
        (opener) => opener.getAttribute('aria-expanded') === 'false',
      ),
      onMissing: 'skip',
    },
    {
      // The card can be past the first page of results; the card then says to search for it.
      id: 'home-collection',
      part: 2,
      url: '/?category=tourism',
      target: tab('collection-card-accommodation'),
      ...tourStepTexts('home-collection'),
      altBody: tourAltText('home-collection'),
      advanceOn: advanceOnUrl(onPath('/collections/accommodation')),
    },
    {
      id: 'collection-dataset',
      part: 2,
      url: '/collections/accommodation',
      target: tab('dataset-link-accommodation.lts'),
      ...tourStepTexts('collection-dataset'),
      advanceOn: advanceOnUrl(onPath(accommodation)),
    },
    {
      id: 'dataset-endpoints',
      part: 3,
      url: accommodation,
      target: tab('metadata-section-endpoints'),
      ...tourStepTexts('dataset-endpoints'),
    },
    {
      id: 'dataset-tab-schema',
      part: 3,
      url: accommodation,
      route: underPath(accommodation),
      target: tab('dataset-tab-schema'),
      ...tourStepTexts('dataset-tab-schema'),
      advanceOn: advanceOnUrl(onPath(`${accommodation}/schema`)),
      onMissing: 'skip',
    },
    {
      id: 'dataset-tab-map',
      part: 3,
      url: accommodation,
      route: underPath(accommodation),
      target: tab('dataset-tab-map'),
      ...tourStepTexts('dataset-tab-map'),
      advanceOn: advanceOnUrl(onPath(`${accommodation}/map`)),
      onMissing: 'skip',
    },
    {
      id: 'dataset-tab-get-data',
      part: 3,
      url: accommodation,
      route: underPath(accommodation),
      target: tab('dataset-tab-get-data'),
      ...tourStepTexts('dataset-tab-get-data'),
      advanceOn: advanceOnUrl(onPath(`${accommodation}/get-data`)),
    },
    {
      id: 'get-data-token',
      part: 4,
      url: `${accommodation}/get-data`,
      target: tab('create-token'),
      ...tourStepTexts('get-data-token'),
      next: { app: 'console', step: 'token-sign-in', url: '/credentials/new' },
    },
    {
      id: 'search-transport',
      part: 7,
      url: '/',
      target: tab('search-bar'),
      ...tourStepTexts('search-transport'),
      advanceOn: advanceOnUrl((url) =>
        /^\s*public\s+transport\s*$/i.test(url.searchParams.get('q') ?? ''),
      ),
      previous: { app: 'console', step: 'console-to-datasets', url: '/' },
    },
    {
      id: 'search-result-sta',
      part: 7,
      url: '/?q=public+transport',
      target: tab('collection-card-sta-public-transport'),
      ...tourStepTexts('search-result-sta'),
      advanceOn: advanceOnUrl(onPath(transport)),
      waitFor: 6000,
    },
    {
      // Only collections with tiles or a live feed have a map; without one the map steps are skipped.
      id: 'sta-map-tab',
      part: 7,
      url: transport,
      target: tab('collection-tab-map'),
      ...tourStepTexts('sta-map-tab'),
      advanceOn: advanceOnUrl(onPath(`${transport}/map`)),
      onMissing: 'skip',
    },
    {
      id: 'sta-map',
      part: 7,
      url: `${transport}/map`,
      target: tab('collection-map'),
      ...tourStepTexts('sta-map'),
      onMissing: 'skip',
    },
    {
      id: 'sta-overview-tab',
      part: 8,
      url: `${transport}/map`,
      target: tab('collection-tab-overview'),
      ...tourStepTexts('sta-overview-tab'),
      skipIf: ({ url }: TourContext) => url.pathname === transport,
      advanceOn: advanceOnUrl(onPath(transport)),
      onMissing: 'skip',
    },
    {
      id: 'sta-gtfs-dataset',
      part: 8,
      url: transport,
      target: tab('dataset-link-sta-public-transport.gtfs-static'),
      ...tourStepTexts('sta-gtfs-dataset'),
      altBody: tourAltText('sta-gtfs-dataset'),
      advanceOn: advanceOnUrl(onPath(gtfs)),
    },
    {
      id: 'gtfs-open-databrowser',
      part: 8,
      url: gtfs,
      target: tab('tool-databrowser'),
      ...tourStepTexts('gtfs-open-databrowser'),
      next: {
        app: 'databrowser',
        step: 'gtfs-routes-tab',
        url: '/catalog/datasets/sta-public-transport.gtfs-static',
      },
    },
  ],
})

/** "What's new" starts on the home page of discovery. */
export const whatsNewEntry: TourEntry = {
  tour: whatsNew.id,
  app: 'discovery',
  step: 'intro',
  url: '/',
}
