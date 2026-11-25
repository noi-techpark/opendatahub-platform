import type { CatalogClient } from '@opendatahub/api'
import { catalogPlugin } from '@opendatahub/catalog-ui/vue'
import { createLocale } from '@opendatahub/i18n'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '../src/router/index.ts'

export function ok<T>(data: T) {
  return { data, response: new Response(null, { status: 200 }) }
}

/** A catalog client whose GET answers are scripted by path. */
export function fakeCatalog(
  answers: Record<string, (init: unknown) => unknown>,
) {
  return {
    GET: async (path: string, init: unknown) => {
      const answer = answers[path]
      if (!answer) throw new Error(`unexpected GET ${path}`)
      return answer(init)
    },
    POST: async () => {
      throw new Error('unexpected POST')
    },
  } as unknown as CatalogClient
}

/** The plugins of the app over a memory history, in English and without a network. */
export function appPlugins(
  client: CatalogClient,
  language: 'en' | 'it' | 'de' = 'en',
) {
  const router = createAppRouter(createMemoryHistory())
  return {
    router,
    plugins: [
      createI18nPlugin(createLocale({ languages: [language], document: null })),
      catalogPlugin(client),
      router,
    ],
  }
}

export const summary = {
  id: 'parking-stations',
  detail: {
    en: { title: 'Parking stations', description: 'Car parks.' },
    it: { title: 'Stazioni di parcheggio' },
  },
  hasLanguage: ['en', 'it'],
  categories: ['mobility'],
  tags: ['parking'],
  owners: ['A22'],
  licenses: ['CC0-1.0'],
  standards: ['opendatahub-timeseries', 'gtfs'],
  natures: ['static', 'realtime'],
  closed: false,
  lifecycle: 'supported',
  distributionCount: 4,
  temporal: { start: '2019-05-01T00:00:00Z' },
  modified: '2026-11-24T10:00:00Z',
} as const
