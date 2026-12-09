import type { TourDefinition } from 'opendatahub-vue-design'
import { vi } from 'vitest'
import { whatsNewCrossings } from './tour/whats-new.ts'

function matchesWidth(query: string, width: number): boolean {
  const bounds = [
    ...[...query.matchAll(/min-width:\s*(\d+)px/g)].map(
      ([, px]) => width >= Number(px),
    ),
    ...[...query.matchAll(/max-width:\s*(\d+)px/g)].map(
      ([, px]) => width <= Number(px),
    ),
  ]
  return bounds.length > 0 && bounds.every(Boolean)
}

/**
 * Stubs `matchMedia` for a screen `width` px wide, so the design system's width breakpoints (the
 * filter drawer, the account sidebar, the header menu) answer as on that screen; any other media
 * query does not match.
 */
export function stubScreenWidth(width: number): void {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: matchesWidth(query, width),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

type CrossingApp = keyof typeof whatsNewCrossings

/**
 * What keeps `app`'s "What's new" from meeting the other app's: a crossing step it lacks or has at
 * another address, or a link to the other app that names no crossing or another address. Empty when
 * the two meet.
 */
export function whatsNewCrossingProblems(
  tour: TourDefinition,
  app: CrossingApp,
): string[] {
  const own: Record<string, string> = whatsNewCrossings[app]
  const problems = Object.entries(own).flatMap(([id, url]) => {
    const step = tour.steps.find((candidate) => candidate.id === id)
    if (!step) return [`${app} has no step ${id}`]
    return step.url === url
      ? []
      : [`${app} has ${id} at ${String(step.url)}, not ${url}`]
  })
  for (const step of tour.steps) {
    for (const link of [step.next, step.previous, step.skipPart]) {
      if (!link || link.app === app || !(link.app in whatsNewCrossings))
        continue
      const theirs: Record<string, string> =
        whatsNewCrossings[link.app as CrossingApp]
      if (theirs[link.step] !== link.url) {
        problems.push(
          `${step.id} links to ${link.app} ${link.step} at ${String(link.url)}, which is no crossing`,
        )
      }
    }
  }
  return problems
}
