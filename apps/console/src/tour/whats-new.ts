import {
  advanceOnClick,
  advanceOnChange,
  advanceOnElement,
  advanceOnUrl,
  defineTour,
  onPath,
  tourTarget,
  type TourAdvance,
} from 'opendatahub-vue-design'
import type { Readable, SessionStatus } from '@opendatahub/auth'
import {
  tourOpenerText,
  tourStepTexts,
  whatsNewLink,
  whatsNewParts,
  whatsNewTourId,
} from '@opendatahub/ui-shell'

/**
 * Advances when a row matching `rows` (told apart by `data-tour-key`) that the step has seen is gone
 * while the list `within` is still on the page: the person removed it, the page did not go away.
 */
export function advanceWhenRowGone(rows: string, within: string): TourAdvance {
  return {
    watch(scope) {
      const seen = new Set<string>()
      scope.onDom(() => {
        if (!document.querySelector(within)) return
        const present = new Set(
          Array.from(document.querySelectorAll(rows), (row) =>
            row.getAttribute('data-tour-key'),
          ).filter((key): key is string => key !== null),
        )
        if ([...seen].some((key) => !present.has(key))) {
          scope.advance()
          return
        }
        for (const key of present) seen.add(key)
      })
    },
  }
}

/**
 * Advances once the session becomes signed in: the page's single sign-on check found a session, so
 * Sign in is gone or never comes, and the step must not wait out its target.
 */
export function advanceWhenSignedIn(
  status: Readable<SessionStatus>,
): TourAdvance {
  return {
    watch(scope) {
      const stop = status.subscribe((value) => {
        if (value === 'signed-in') scope.advance()
      })
      scope.signal.addEventListener('abort', stop)
    },
  }
}

/**
 * The console's steps of "What's new": parts 6 and 7. `status` is the
 * session's: the sign-in step is a guard, passed by a person who is or becomes signed in.
 */
export function whatsNewTour(status: Readable<SessionStatus>) {
  return defineTour({
    id: whatsNewTourId,
    parts: whatsNewParts,
    steps: [
      {
        id: 'token-sign-in',
        part: 6,
        url: '/credentials/new',
        target: tourTarget('sign-in'),
        ...tourStepTexts('token-sign-in'),
        // The session check often ends after the step is entered: a session it finds takes Sign in away.
        advanceOn: [advanceOnClick(), advanceWhenSignedIn(status)],
        skipIf: () => status.get() === 'signed-in',
        onMissing: 'skip',
        previous: whatsNewLink('discovery', 'get-data-token'),
      },
      {
        id: 'token-name',
        part: 6,
        url: '/credentials/new',
        target: tourTarget('token-name'),
        ...tourStepTexts('token-name'),
        // A typing step waits for Next: the person decides when the name is done.
        onMissing: 'skip',
      },
      {
        id: 'token-permissions',
        part: 6,
        url: '/credentials/new',
        target: tourTarget('token-permissions'),
        ...tourStepTexts('token-permissions'),
        // Above the block: below it is the box the text speaks of.
        placement: 'top',
      },
      {
        id: 'token-expiration',
        part: 6,
        url: '/credentials/new',
        target: tourTarget('token-expiration'),
        ...tourStepTexts('token-expiration'),
        advanceOn: advanceOnChange(tourTarget('token-expiration')),
      },
      {
        id: 'token-submit',
        part: 6,
        url: '/credentials/new',
        target: tourTarget('token-submit'),
        ...tourStepTexts('token-submit'),
        advanceOn: advanceOnElement(tourTarget('token-reveal')),
      },
      {
        // Shown only while the reveal dialog is open: Next without a token goes on to the list.
        id: 'token-reveal',
        part: 6,
        url: '/credentials/new',
        target: tourTarget('token-reveal'),
        ...tourStepTexts('token-reveal'),
        skipIf: () =>
          document.querySelector(tourTarget('token-reveal')) === null,
        advanceOn: advanceOnUrl(onPath('/credentials')),
      },
      {
        id: 'token-list',
        part: 6,
        url: '/credentials',
        target: tourTarget('token-list'),
        ...tourStepTexts('token-list'),
        // Optional: a person who revokes the test token moves on once it is gone from the list.
        advanceOn: advanceWhenRowGone(
          tourTarget('token-row'),
          tourTarget('token-list'),
        ),
      },
      {
        id: 'console-nav-dashboard',
        part: 7,
        url: '/credentials',
        target: tourTarget('account-nav-overview'),
        opener: tourTarget('account-nav-open'),
        openerText: tourOpenerText('account-nav-open'),
        ...tourStepTexts('console-nav-dashboard'),
        advanceOn: advanceOnUrl(onPath('/')),
      },
      {
        id: 'console-dashboard',
        part: 7,
        url: '/',
        // A stop to look around the dashboard: no target, the page stays usable until Continue.
        explore: true,
        ...tourStepTexts('console-dashboard'),
      },
      {
        // A card whose Next hands back to the dataset the token was made for: no link here leads there.
        id: 'console-to-dataset',
        part: 7,
        url: '/',
        ...tourStepTexts('console-to-dataset'),
        next: whatsNewLink('discovery', 'gtfs-open-databrowser'),
      },
    ],
  })
}
