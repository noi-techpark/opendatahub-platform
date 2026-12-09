import {
  advanceOnChange,
  advanceOnElement,
  advanceOnInput,
  advanceOnUrl,
  defineTour,
} from 'opendatahub-vue-design'
import type { SessionStatus } from '@opendatahub/auth'
import {
  tourOpenerText,
  tourStepTexts,
  type TourEntry,
} from '@opendatahub/ui-shell'

const onPath = (path: string) => (url: URL) => url.pathname === path
const tab = (selector: string) => `[data-tour="${selector}"]`

/**
 * The console's steps of "What's new" (docs/tour-whats-new.html, parts 5 and 6). `status` is the
 * session's: the sign-in step is a guard, passed at once by a person who already has a session.
 */
export function whatsNewTour(status: () => SessionStatus) {
  return defineTour({
    id: 'whats-new',
    parts: 14,
    steps: [
      {
        id: 'token-sign-in',
        part: 5,
        url: '/credentials/new',
        target: tab('sign-in'),
        ...tourStepTexts('token-sign-in'),
        skipIf: () => status() !== 'signed-out',
        previous: {
          app: 'discovery',
          step: 'get-data-token',
          url: '/datasets/accommodation.lts/get-data',
        },
        // People without an account go on with the catalog search.
        skipPart: { app: 'discovery', step: 'search-transport', url: '/' },
      },
      {
        id: 'token-name',
        part: 5,
        url: '/credentials/new',
        target: tab('token-name'),
        ...tourStepTexts('token-name'),
        advanceOn: advanceOnInput(
          tab('token-name'),
          (value) => value.trim() !== '',
        ),
        onMissing: 'skip',
      },
      {
        id: 'token-permissions',
        part: 5,
        url: '/credentials/new',
        target: tab('token-permissions'),
        ...tourStepTexts('token-permissions'),
      },
      {
        id: 'token-expiration',
        part: 5,
        url: '/credentials/new',
        target: tab('token-expiration'),
        ...tourStepTexts('token-expiration'),
        advanceOn: advanceOnChange(tab('token-expiration')),
      },
      {
        id: 'token-submit',
        part: 5,
        url: '/credentials/new',
        target: tab('token-submit'),
        ...tourStepTexts('token-submit'),
        advanceOn: advanceOnElement(tab('token-reveal')),
      },
      {
        // Shown only while the reveal dialog is open: Next without a token goes on to the list.
        id: 'token-reveal',
        part: 5,
        url: '/credentials/new',
        target: tab('token-reveal'),
        ...tourStepTexts('token-reveal'),
        skipIf: () => document.querySelector(tab('token-reveal')) === null,
        advanceOn: advanceOnUrl(onPath('/credentials')),
      },
      {
        id: 'token-list',
        part: 5,
        url: '/credentials',
        target: tab('token-list'),
        ...tourStepTexts('token-list'),
      },
      {
        id: 'console-nav-dashboard',
        part: 6,
        url: '/credentials',
        target: tab('account-nav-overview'),
        opener: tab('account-nav-open'),
        openerText: tourOpenerText('account-nav-open'),
        ...tourStepTexts('console-nav-dashboard'),
        advanceOn: advanceOnUrl(onPath('/')),
      },
      {
        id: 'console-dashboard',
        part: 6,
        url: '/',
        target: tab('console-dashboard'),
        ...tourStepTexts('console-dashboard'),
      },
      {
        id: 'console-to-datasets',
        part: 6,
        url: '/',
        target: tab('nav-datasets'),
        opener: tab('header-menu'),
        openerText: tourOpenerText('header-menu'),
        ...tourStepTexts('console-to-datasets'),
        next: { app: 'discovery', step: 'search-transport', url: '/' },
      },
    ],
  })
}

/** "What's new" starts on the home page of discovery, which the console links to. */
export const whatsNewEntry: TourEntry = {
  tour: 'whats-new',
  app: 'discovery',
  step: 'intro',
  url: '/',
}
