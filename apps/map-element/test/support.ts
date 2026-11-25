import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

/** Runs a composable inside a component so its watchers and cleanup have an owner. */
export async function withSetup<T>(setup: () => T) {
  let value!: T
  const wrapper = mount(
    defineComponent({
      setup() {
        value = setup()
        return () => h('div')
      },
    }),
  )
  await flushPromises()
  return { value, wrapper }
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

/** A fetch that answers by path and records what was asked. */
export function fakeFetch(routes: Record<string, () => Response>) {
  const asked: string[] = []
  const fetcher = (async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    asked.push(`${url.pathname}${url.search}`)
    const answer = routes[url.pathname]
    return answer ? answer() : json({ title: 'Not found' }, 404)
  }) as typeof fetch
  return { fetcher, asked }
}
