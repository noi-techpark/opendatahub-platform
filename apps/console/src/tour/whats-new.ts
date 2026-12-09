import {
  advanceOnClick,
  advanceOnChange,
  advanceOnElement,
  advanceOnInput,
  advanceOnUrl,
  defineTour,
  onPath,
  tourTarget,
} from 'opendatahub-vue-design'
import type { SessionStatus } from '@opendatahub/auth'
import {
  tourOpenerText,
  tourStepTexts,
  whatsNewLink,
  whatsNewParts,
  whatsNewTourId,
} from '@opendatahub/ui-shell'

/**
 * The console's steps of "What's new" (docs/tour-whats-new.html, parts 5 and 6). `status` is the
 * session's: the sign-in step is a guard, passed at once by a person who is signed in.
 */
export function whatsNewTour(status: () => SessionStatus) {
  return defineTour({
    id: whatsNewTourId,
    parts: whatsNewParts,
    steps: [
      {
        id: 'token-sign-in',
        part: 5,
        url: '/credentials/new',
        target: tourTarget('sign-in'),
        ...tourStepTexts('token-sign-in'),
        advanceOn: advanceOnClick(),
        // While the session is still being checked the step waits for Sign in, and skips if it never shows.
        skipIf: () => status() === 'signed-in',
        onMissing: 'skip',
        previous: whatsNewLink('discovery', 'get-data-token'),
        // People without an account go on with the catalog search.
        skipPart: whatsNewLink('discovery', 'search-transport'),
      },
      {
        id: 'token-name',
        part: 5,
        url: '/credentials/new',
        target: tourTarget('token-name'),
        ...tourStepTexts('token-name'),
        advanceOn: advanceOnInput(
          tourTarget('token-name'),
          (value) => value.trim().length >= 3,
        ),
        onMissing: 'skip',
      },
      {
        id: 'token-permissions',
        part: 5,
        url: '/credentials/new',
        target: tourTarget('token-permissions'),
        ...tourStepTexts('token-permissions'),
        // Above the block: below it is the box the text speaks of.
        placement: 'top',
      },
      {
        id: 'token-expiration',
        part: 5,
        url: '/credentials/new',
        target: tourTarget('token-expiration'),
        ...tourStepTexts('token-expiration'),
        advanceOn: advanceOnChange(tourTarget('token-expiration')),
      },
      {
        id: 'token-submit',
        part: 5,
        url: '/credentials/new',
        target: tourTarget('token-submit'),
        ...tourStepTexts('token-submit'),
        advanceOn: advanceOnElement(tourTarget('token-reveal')),
      },
      {
        // Shown only while the reveal dialog is open: Next without a token goes on to the list.
        id: 'token-reveal',
        part: 5,
        url: '/credentials/new',
        target: tourTarget('token-reveal'),
        ...tourStepTexts('token-reveal'),
        skipIf: () =>
          document.querySelector(tourTarget('token-reveal')) === null,
        advanceOn: advanceOnUrl(onPath('/credentials')),
      },
      {
        id: 'token-list',
        part: 5,
        url: '/credentials',
        target: tourTarget('token-list'),
        ...tourStepTexts('token-list'),
      },
      {
        id: 'console-nav-dashboard',
        part: 6,
        url: '/credentials',
        target: tourTarget('account-nav-overview'),
        opener: tourTarget('account-nav-open'),
        openerText: tourOpenerText('account-nav-open'),
        ...tourStepTexts('console-nav-dashboard'),
        advanceOn: advanceOnUrl(onPath('/')),
      },
      {
        id: 'console-dashboard',
        part: 6,
        url: '/',
        // The page is all widgets; the button the text names is the compact target while it shows.
        target: [
          tourTarget('dashboard-customise'),
          tourTarget('console-dashboard'),
        ],
        ...tourStepTexts('console-dashboard'),
      },
      {
        id: 'console-to-datasets',
        part: 6,
        url: '/',
        target: tourTarget('nav-datasets'),
        opener: tourTarget('header-menu'),
        openerText: tourOpenerText('header-menu'),
        ...tourStepTexts('console-to-datasets'),
        advanceOn: advanceOnClick(),
        next: whatsNewLink('discovery', 'search-transport'),
      },
    ],
  })
}
