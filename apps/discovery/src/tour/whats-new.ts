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

const transport = '/collections/sta-public-transport'

/**
 * The row of a dataset list that holds `link`, a table row on wider screens and a card on a phone: the
 * design system's DataTable carries no anchor of its own on a row, and the whole row opens the dataset.
 */
const rowOf = (link: string) => `tbody > tr:has(${link}), ul > li:has(${link})`
const gtfs = '/datasets/sta-public-transport.gtfs-static'

/** Discovery's steps of "What's new": parts 1 to 5 and 8. */
export const whatsNew = defineTour({
  id: whatsNewTourId,
  parts: whatsNewParts,
  steps: [
    { id: 'intro', part: 1, url: '/', ...tourStepTexts('intro') },
    {
      id: 'home-format',
      part: 1,
      url: '/',
      target: tourTarget('filter-standard-gtfs'),
      opener: tourTarget('filters-open'),
      openerText: tourOpenerText('filters-open'),
      ...tourStepTexts('home-format'),
      advanceOn: advanceOnUrl((url) =>
        url.searchParams.getAll('standard').includes('gtfs'),
      ),
    },
    {
      // Exists on a phone only, while the filter drawer is open.
      id: 'home-format-apply',
      part: 1,
      url: '/?standard=gtfs',
      target: `${tourTarget('filters-drawer')} ${tourTarget('filters-apply')}`,
      ...tourStepTexts('home-format-apply'),
      skipIf: () =>
        document.querySelector(tourTarget('filters-drawer')) === null,
      advanceOn: advanceOnElement(
        tourTarget('filters-open'),
        (opener) => opener.getAttribute('aria-expanded') === 'false',
      ),
      onMissing: 'skip',
    },
    {
      id: 'search-transport',
      part: 1,
      url: '/?standard=gtfs',
      target: tourTarget('search-bar'),
      ...tourStepTexts('search-transport'),
      // Moves on once the term is typed, the person paused or pressed Enter, and the result is on the page.
      advanceOn: advanceOnInput(tourTarget('search-bar'), {
        expect: 'public transport',
        result: tourTarget('collection-card-sta-public-transport'),
      }),
    },
    {
      // The card can be past the first page of results; the card then says to search for it.
      id: 'home-collection',
      part: 2,
      url: '/?standard=gtfs&q=public+transport',
      // The whole card opens the collection; the advance follows the address, wherever it was pressed.
      target: tourTarget('collection-card-sta-public-transport'),
      ...tourStepTexts('home-collection'),
      ...tourAltTexts('home-collection'),
      advanceOn: advanceOnUrl(onPath(transport)),
    },
    {
      ...tourExploreStep('explore-collection-overview'),
      part: 2,
      url: transport,
      allow: underPath(transport),
    },
    {
      // Only collections with tiles or a live feed have a map; without one the map steps are skipped.
      id: 'sta-map-tab',
      part: 3,
      url: transport,
      target: tourTarget('collection-tab-map'),
      ...tourStepTexts('sta-map-tab'),
      advanceOn: advanceOnUrl(onPath(`${transport}/map`)),
      onMissing: 'skip',
    },
    {
      ...tourExploreStep('explore-collection-map'),
      part: 3,
      url: `${transport}/map`,
      skipIf: () =>
        document.querySelector(tourTarget('collection-tab-map')) === null,
      allow: underPath(transport),
    },
    {
      // Shown on the map: it says what the map holds and leads back to the list.
      id: 'sta-overview-tab',
      part: 3,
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
      part: 3,
      url: transport,
      target: rowOf(
        tourTarget('dataset-link-sta-public-transport.gtfs-static'),
      ),
      ...tourStepTexts('sta-gtfs-dataset'),
      ...tourAltTexts('sta-gtfs-dataset'),
      advanceOn: advanceOnUrl(onPath(gtfs)),
    },
    // The Overview, section by section in page order; a section the dataset lacks is skipped.
    {
      id: 'dataset-endpoints',
      part: 4,
      url: gtfs,
      target: tourTarget('metadata-section-endpoints'),
      ...tourStepTexts('dataset-endpoints'),
      onMissing: 'skip',
    },
    {
      id: 'dataset-providers',
      part: 4,
      url: gtfs,
      target: tourTarget('metadata-section-providers'),
      ...tourStepTexts('dataset-providers'),
      onMissing: 'skip',
    },
    {
      id: 'dataset-about',
      part: 4,
      url: gtfs,
      target: tourTarget('dataset-about'),
      ...tourStepTexts('dataset-about'),
      onMissing: 'skip',
    },
    {
      id: 'dataset-coverage',
      part: 4,
      url: gtfs,
      target: tourTarget('dataset-coverage'),
      ...tourStepTexts('dataset-coverage'),
      onMissing: 'skip',
    },
    {
      id: 'dataset-tab-get-data',
      part: 5,
      url: gtfs,
      target: tourTarget('dataset-tab-get-data'),
      ...tourStepTexts('dataset-tab-get-data'),
      advanceOn: advanceOnUrl(onPath(`${gtfs}/get-data`)),
    },
    {
      id: 'get-data-token',
      part: 5,
      url: `${gtfs}/get-data`,
      target: tourTarget('create-token'),
      ...tourStepTexts('get-data-token'),
      advanceOn: advanceOnClick(),
      next: whatsNewLink('console', 'token-sign-in'),
    },
    {
      // Where the console hands back once the dashboard is seen, and where a skipped token part lands.
      id: 'gtfs-open-databrowser',
      part: 8,
      url: gtfs,
      target: tourTarget('tool-databrowser'),
      ...tourStepTexts('gtfs-open-databrowser'),
      advanceOn: advanceOnClick(),
      previous: whatsNewLink('console', 'console-to-dataset'),
      next: {
        app: 'databrowser',
        step: 'gtfs-routes-tab',
        url: '/catalog/datasets/sta-public-transport.gtfs-static',
      },
    },
  ],
})
