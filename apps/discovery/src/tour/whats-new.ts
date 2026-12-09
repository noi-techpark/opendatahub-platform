import {
  advanceOnClick,
  advanceOnElement,
  advanceOnInput,
  advanceOnUrl,
  defineTour,
  onPath,
  tourTarget,
  underPath,
  type TourContext,
} from 'opendatahub-vue-design'
import {
  tourAltTexts,
  tourExploreStep,
  tourOpenerText,
  tourStepTexts,
  whatsNewLink,
  whatsNewParts,
  whatsNewTourId,
} from '@opendatahub/ui-shell'

const accommodation = '/datasets/accommodation.lts'
const transport = '/collections/sta-public-transport'
const gtfs = '/datasets/sta-public-transport.gtfs-static'

/** Discovery's steps of "What's new" (docs/tour-whats-new.html, parts 1 to 4 and 7 to 8). */
export const whatsNew = defineTour({
  id: whatsNewTourId,
  parts: whatsNewParts,
  steps: [
    { id: 'intro', part: 1, url: '/', ...tourStepTexts('intro') },
    {
      id: 'home-category',
      part: 1,
      url: '/',
      target: tourTarget('filter-category-tourism'),
      opener: tourTarget('filters-open'),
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
      target: `${tourTarget('filters-drawer')} ${tourTarget('filters-apply')}`,
      ...tourStepTexts('home-category-apply'),
      skipIf: () =>
        document.querySelector(tourTarget('filters-drawer')) === null,
      advanceOn: advanceOnElement(
        tourTarget('filters-open'),
        (opener) => opener.getAttribute('aria-expanded') === 'false',
      ),
      onMissing: 'skip',
    },
    {
      // The card can be past the first page of results; the card then says to search for it.
      id: 'home-collection',
      part: 2,
      url: '/?category=tourism',
      target: `${tourTarget('collection-card-accommodation')} a`,
      ...tourStepTexts('home-collection'),
      ...tourAltTexts('home-collection'),
      advanceOn: advanceOnUrl(onPath('/collections/accommodation')),
    },
    {
      id: 'collection-dataset',
      part: 2,
      url: '/collections/accommodation',
      target: tourTarget('dataset-link-accommodation.lts'),
      ...tourStepTexts('collection-dataset'),
      // Beside the link, so the list the text speaks of stays in view.
      placement: 'right',
      advanceOn: advanceOnUrl(onPath(accommodation)),
    },
    // The Overview, section by section in page order; a section the dataset lacks is skipped.
    {
      id: 'dataset-endpoints',
      part: 3,
      url: accommodation,
      target: tourTarget('metadata-section-endpoints'),
      ...tourStepTexts('dataset-endpoints'),
      onMissing: 'skip',
    },
    {
      id: 'dataset-providers',
      part: 3,
      url: accommodation,
      target: tourTarget('metadata-section-providers'),
      ...tourStepTexts('dataset-providers'),
      onMissing: 'skip',
    },
    {
      id: 'dataset-about',
      part: 3,
      url: accommodation,
      target: tourTarget('dataset-about'),
      ...tourStepTexts('dataset-about'),
      onMissing: 'skip',
    },
    {
      id: 'dataset-coverage',
      part: 3,
      url: accommodation,
      target: tourTarget('dataset-coverage'),
      ...tourStepTexts('dataset-coverage'),
      onMissing: 'skip',
    },
    {
      id: 'dataset-tab-schema',
      part: 3,
      url: accommodation,
      route: underPath(accommodation),
      target: tourTarget('dataset-tab-schema'),
      ...tourStepTexts('dataset-tab-schema'),
      advanceOn: advanceOnUrl(onPath(`${accommodation}/schema`)),
      onMissing: 'skip',
    },
    {
      ...tourExploreStep('explore-dataset-schema'),
      part: 3,
      url: `${accommodation}/schema`,
      skipIf: () =>
        document.querySelector(tourTarget('dataset-tab-schema')) === null,
      allow: underPath(accommodation),
    },
    {
      id: 'dataset-tab-map',
      part: 3,
      url: `${accommodation}/schema`,
      route: underPath(accommodation),
      target: tourTarget('dataset-tab-map'),
      ...tourStepTexts('dataset-tab-map'),
      advanceOn: advanceOnUrl(onPath(`${accommodation}/map`)),
      onMissing: 'skip',
    },
    {
      ...tourExploreStep('explore-dataset-map'),
      part: 3,
      url: `${accommodation}/map`,
      skipIf: () =>
        document.querySelector(tourTarget('dataset-tab-map')) === null,
      allow: underPath(accommodation),
    },
    {
      id: 'dataset-tab-get-data',
      part: 3,
      url: `${accommodation}/map`,
      route: underPath(accommodation),
      target: tourTarget('dataset-tab-get-data'),
      ...tourStepTexts('dataset-tab-get-data'),
      advanceOn: advanceOnUrl(onPath(`${accommodation}/get-data`)),
    },
    {
      ...tourExploreStep('explore-dataset-get-data'),
      part: 4,
      url: `${accommodation}/get-data`,
      allow: underPath(accommodation),
    },
    {
      id: 'get-data-token',
      part: 4,
      url: `${accommodation}/get-data`,
      target: tourTarget('create-token'),
      ...tourStepTexts('get-data-token'),
      advanceOn: advanceOnClick(),
      next: whatsNewLink('console', 'token-sign-in'),
    },
    {
      id: 'search-transport',
      part: 7,
      url: '/',
      target: tourTarget('search-bar'),
      ...tourStepTexts('search-transport'),
      // Moves on once the term is typed, the person paused or pressed Enter, and the result is on the page.
      advanceOn: advanceOnInput(tourTarget('search-bar'), {
        expect: 'public transport',
        result: tourTarget('collection-card-sta-public-transport'),
      }),
      previous: whatsNewLink('console', 'console-to-datasets'),
    },
    {
      id: 'search-result-sta',
      part: 7,
      url: '/?q=public+transport',
      target: `${tourTarget('collection-card-sta-public-transport')} a`,
      ...tourStepTexts('search-result-sta'),
      advanceOn: advanceOnUrl(onPath(transport)),
      waitFor: 6000,
    },
    {
      ...tourExploreStep('explore-collection-overview'),
      part: 7,
      url: transport,
      allow: underPath(transport),
    },
    {
      // Only collections with tiles or a live feed have a map; without one the map steps are skipped.
      id: 'sta-map-tab',
      part: 7,
      url: transport,
      target: tourTarget('collection-tab-map'),
      ...tourStepTexts('sta-map-tab'),
      advanceOn: advanceOnUrl(onPath(`${transport}/map`)),
      onMissing: 'skip',
    },
    {
      ...tourExploreStep('explore-collection-map'),
      part: 7,
      url: `${transport}/map`,
      skipIf: () =>
        document.querySelector(tourTarget('collection-tab-map')) === null,
      allow: underPath(transport),
    },
    {
      // Shown on the map: it says what the map holds and leads back to the list.
      id: 'sta-overview-tab',
      part: 7,
      url: `${transport}/map`,
      target: tourTarget('collection-tab-overview'),
      ...tourStepTexts('sta-overview-tab'),
      // Beside the tab, so the layer list the text speaks of stays in view.
      placement: 'right',
      skipIf: ({ url }: TourContext) => url.pathname === transport,
      advanceOn: advanceOnUrl(onPath(transport)),
      onMissing: 'skip',
    },
    {
      id: 'sta-gtfs-dataset',
      part: 8,
      url: transport,
      target: tourTarget('dataset-link-sta-public-transport.gtfs-static'),
      ...tourStepTexts('sta-gtfs-dataset'),
      ...tourAltTexts('sta-gtfs-dataset'),
      advanceOn: advanceOnUrl(onPath(gtfs)),
    },
    {
      id: 'gtfs-open-databrowser',
      part: 8,
      url: gtfs,
      target: tourTarget('tool-databrowser'),
      ...tourStepTexts('gtfs-open-databrowser'),
      advanceOn: advanceOnClick(),
      next: {
        app: 'databrowser',
        step: 'gtfs-routes-tab',
        url: '/catalog/datasets/sta-public-transport.gtfs-static',
      },
    },
  ],
})
