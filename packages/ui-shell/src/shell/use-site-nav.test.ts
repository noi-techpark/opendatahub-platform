import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { appUrls, harness } from '../../test/support.ts'
import { useSiteNav } from './use-site-nav.ts'

const docsUrl = 'https://docs.example'

function links() {
  const probe = defineComponent({
    setup() {
      const items = useSiteNav({ appUrls, docsUrl })
      return () =>
        h(
          'ul',
          items.value.map((item) =>
            h('li', { 'data-label': item.label }, item.href ?? item.to),
          ),
        )
    },
  })
  const wrapper = harness().mountShell(probe)
  return Object.fromEntries(
    wrapper
      .findAll('li')
      .map((item) => [item.attributes('data-label'), item.text()]),
  )
}

describe('the header navigation', () => {
  it('leads to the website, discovery and the documentation of the environment it runs in', () => {
    expect(links()).toEqual({
      Collections: appUrls.discovery,
      About: appUrls.website,
      'API docs': docsUrl,
    })
  })
})
