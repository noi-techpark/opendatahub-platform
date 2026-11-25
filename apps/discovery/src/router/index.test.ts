import { describe, expect, it } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from './index.ts'

async function resolve(path: string) {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  return router.currentRoute.value
}

describe('the discovery router', () => {
  it('takes a distribution id with dots as one segment', async () => {
    const route = await resolve(
      '/distributions/parking-stations.bolzano.inventory',
    )
    expect(route.params.id).toBe('parking-stations.bolzano.inventory')
    expect(route.meta.tab).toBe('overview')
  })

  it('names the tab of a distribution in its path', async () => {
    const schema = await resolve('/distributions/a.b/schema')
    expect(schema.params.id).toBe('a.b')
    expect(schema.meta.tab).toBe('schema')
    expect((await resolve('/distributions/a.b/sample')).meta.tab).toBe('sample')
  })

  it('sends the old live path to the sample', async () => {
    const route = await resolve('/distributions/a.b/live')
    expect(route.path).toBe('/distributions/a.b/sample')
    expect(route.meta.tab).toBe('sample')
  })

  it('keeps the deep links of the search box', async () => {
    const route = await resolve('/datasets?q=parking&category=mobility')
    expect(route.query).toEqual({ q: 'parking', category: 'mobility' })
  })

  it('reads an encoded id back as it was', async () => {
    const route = await resolve('/datasets/' + encodeURIComponent('a b'))
    expect(route.params.id).toBe('a b')
  })

  it('shows the not-found page for any other path', async () => {
    const route = await resolve('/no/such/page')
    expect(route.matched).toHaveLength(1)
    expect(route.matched[0]?.path).toBe('/:path(.*)*')
  })

  it('does not ask anyone to sign in: no route is protected', async () => {
    for (const path of ['/', '/datasets', '/datasets/x', '/distributions/x']) {
      expect((await resolve(path)).meta).not.toHaveProperty('requiresSignIn')
    }
  })
})
