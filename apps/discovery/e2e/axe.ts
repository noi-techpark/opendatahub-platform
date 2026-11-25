import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// Findings in the design system's header that cannot be fixed here: the avatar's initials reach
// 4.49:1 where 4.5:1 is asked, and the avatar button and the wordmark link have an accessible name
// that does not contain their visible text. They are left out until the design system fixes them.
const frameIssues: Record<string, RegExp> = {
  'color-contrast': /rounded-full[^>]*uppercase[^>]*>[A-Z]{1,3}<\/span>/,
  'label-content-name-mismatch':
    /aria-label="(Account: [^"]*|OpenDataHub[^"]*)"/,
}

/** Scans the page against WCAG 2.1 A and AA and fails on any violation. */
export async function scan(page: Page, name: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('.maplibregl-canvas')
    .analyze()
  await test.info().attach(`axe-${name}.json`, {
    body: JSON.stringify(results, null, 2),
    contentType: 'application/json',
  })
  const summary = results.violations
    .map((violation) => ({
      rule: violation.id,
      impact: violation.impact,
      nodes: violation.nodes
        .filter((node) => !frameIssues[violation.id]?.test(node.html))
        .map((node) => node.target.join(' ')),
    }))
    .filter((violation) => violation.nodes.length > 0)
  expect(summary, `axe violations on ${name}`).toEqual([])
}
