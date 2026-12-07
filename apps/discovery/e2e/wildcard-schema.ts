import type { Page } from '@playwright/test'

/**
 * No dataset of the seed has a schema with a wildcard key, so the notation help is never
 * shown for real data. This adds a field with `*` to the schema answer of one dataset.
 */
export async function withWildcardField(page: Page, dataset: string) {
  await page.route(`**/v1/datasets/${dataset}/schema`, async (route) => {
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
  })
}
