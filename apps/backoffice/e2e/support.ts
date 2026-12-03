import { createCatalogClient, type CatalogClient } from '@opendatahub/api'
import { expect, type Page } from '@playwright/test'
import { expectPicked, pick, picked } from './select.ts'

export const catalogApi =
  process.env.CATALOG_API_URL ?? 'http://catalog.localhost:8800'

/** The persona of `deploy/local/keycloak`: its password is its name. */
export type Persona =
  | 'user'
  | 'editor'
  | 'pipeline-viewer'
  | 'pipeline-operator'
  | 'pipeline-author'

/** `pipeline-author` holds catalog-editor and every engine role: the one persona that writes. */
export const writer: Persona = 'pipeline-author'

export async function signInAtKeycloak(page: Page, persona: Persona) {
  await page.getByLabel('Username or email').fill(persona)
  await page.getByLabel('Password', { exact: true }).fill(persona)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/** Opens a path signed in as a persona: the page asks to sign in, and the person does. */
export async function openAs(page: Page, persona: Persona, path = '/') {
  await page.goto(path)
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/auth\.localhost:8800\/auth\/realms\/noi/)
  await signInAtKeycloak(page, persona)
  await expect(page).toHaveURL((url) => url.pathname !== '/auth/callback')
  await useEnglish(page)
}

/** A person's saved language wins over the browser's; the specs read English. */
async function useEnglish(page: Page) {
  const language = page.locator('header').getByRole('combobox')
  await expect(language).toBeVisible()
  if ((await picked(language)) !== 'en') await pick(language, 'en')
  await expectPicked(language, 'en')
}

export function catalog(): CatalogClient {
  return createCatalogClient({ catalogApiUrl: catalogApi })
}

export async function firstDataset() {
  const { data } = await catalog().GET('/v1/datasets', {
    params: { query: { pagesize: 1 } },
  })
  const dataset = data?.items[0]
  if (!dataset)
    throw new Error('The stack has no dataset; run make seed first.')
  return dataset
}

export async function distributionWith(
  standard: 'opendatahub-content' | 'opendatahub-timeseries' | 'gtfs',
) {
  const { data } = await catalog().GET('/v1/distributions', {
    params: {
      query: { standard: [standard], lifecycle: ['supported'], pagesize: 1 },
    },
  })
  const distribution = data?.items[0]
  if (!distribution) {
    throw new Error(`No supported ${standard} distribution is registered.`)
  }
  return distribution
}

export async function closedDistribution() {
  const client = catalog()
  const { data } = await client.GET('/v1/datasets', {
    params: { query: { access: ['partly', 'closed'], pagesize: 1 } },
  })
  const found = data?.items[0]
  if (!found) throw new Error('No dataset has a closed provider.')
  const { data: dataset } = await client.GET('/v1/datasets/{id}', {
    params: { path: { id: found.id } },
  })
  const summary = dataset?.distributions.find((item) => item.closed)
  if (!summary) throw new Error('The dataset has no closed distribution.')
  const { data: distribution } = await client.GET('/v1/distributions/{id}', {
    params: { path: { id: summary.id } },
  })
  if (!distribution) throw new Error('The distribution is not readable.')
  return distribution
}
