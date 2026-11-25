import type { CatalogClient } from '@opendatahub/api'
import { createLocale } from '@opendatahub/i18n'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, type Plugin } from 'vue'
import { catalogPlugin } from '../src/vue/index.ts'

export function ok<T>(data: T) {
  return { data, response: new Response(null, { status: 200 }) }
}

export function problem(status: number, detail: string) {
  return {
    error: { detail, title: 'Problem' },
    response: new Response(null, { status }),
  }
}

/** A client whose answers the test scripts; only the verbs the tests use exist. */
export function fakeClient(handlers: {
  GET?: (path: string, init: unknown) => unknown
  POST?: (path: string, init: unknown) => unknown
}) {
  return {
    GET: async (path: string, init: unknown) => handlers.GET?.(path, init),
    POST: async (path: string, init: unknown) => handlers.POST?.(path, init),
  } as unknown as CatalogClient
}

/** Runs a composable inside a component with the catalog and a language installed. */
export async function withComposable<T>(
  client: CatalogClient,
  setup: () => T,
  plugins: Plugin[] = [],
) {
  let value!: T
  const wrapper = mount(
    defineComponent({
      setup() {
        value = setup()
        return () => h('div')
      },
    }),
    {
      global: {
        plugins: [
          catalogPlugin(client),
          createI18nPlugin(createLocale({ languages: ['en'], document: null })),
          ...plugins,
        ],
      },
    },
  )
  await flushPromises()
  return { value, wrapper }
}
