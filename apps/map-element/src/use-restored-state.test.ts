import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { withSetup } from '../test/support.ts'
import { resolveOptions } from './options.ts'
import { useRestoredState } from './use-restored-state.ts'

async function start(config: object = {}) {
  const options = ref(resolveOptions({}, config).options)
  const selected = ref<string>()
  const query = ref('')
  await withSetup(() => useRestoredState({ options, selected, query }))
  return { options, selected, query }
}

describe('useRestoredState', () => {
  it('starts from the place and the search the host names', async () => {
    const { selected, query } = await start({ selected: 'a:1', query: 'bus' })
    expect(selected.value).toBe('a:1')
    expect(query.value).toBe('bus')
  })

  it('follows the host, and clears the place when the host does', async () => {
    const { options, selected } = await start({ selected: 'a:1' })
    options.value = { ...options.value, selected: 'b:2' }
    await flushPromises()
    expect(selected.value).toBe('b:2')
    options.value = { ...options.value, selected: '' }
    await flushPromises()
    expect(selected.value).toBeUndefined()
  })

  it('leaves the typing alone when the host gives back the trimmed text', async () => {
    const { options, query } = await start()
    query.value = 'bus '
    options.value = { ...options.value, query: 'bus' }
    await flushPromises()
    expect(query.value).toBe('bus ')
  })
})
