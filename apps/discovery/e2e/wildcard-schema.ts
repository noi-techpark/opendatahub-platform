import type { Page } from '@playwright/test'

/**
 * No distribution of the seed has a schema with a wildcard key, so the notation help is never
 * shown for real data. This adds a field with `*` to the schema answer of one distribution.
 */
export async function withWildcardField(page: Page, distribution: string) {
  await page.route(
    `**/v1/distributions/${distribution}/schema`,
    async (route) => {
      const response = await route.fetch()
      const body = await response.json()
      body.fields.push({
        path: 'extras.*',
        type: 'string',
        fillPercentage: 40,
        distinctCount: 3,
        topValues: [],
      })
      await route.fulfill({ response, json: body })
    },
  )
}
