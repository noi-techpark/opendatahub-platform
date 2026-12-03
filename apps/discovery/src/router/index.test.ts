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

  it('has the API & download tab at get-data', async () => {
    const route = await resolve('/distributions/a.b/get-data?view=python')
    expect(route.params.id).toBe('a.b')
    expect(route.meta.tab).toBe('getData')
    expect(route.query.view).toBe('python')
  })

  it('has the request step of a distribution and of a dataset, each in its own view', async () => {
    const distribution = await resolve('/distributions/a.b/request')
    expect(distribution.params.id).toBe('a.b')
    expect(distribution.matched[0]?.path).toBe('/distributions/:id/request')
    const dataset = await resolve('/datasets/parking-stations/request')
    expect(dataset.params.id).toBe('parking-stations')
    expect(dataset.matched[0]?.path).toBe('/datasets/:id/request')
  })

  it('has the sign-up address of pages outside the apps', async () => {
    expect((await resolve('/register')).matched[0]?.path).toBe('/register')
  })

  it('sends the old live path to the sample', async () => {
    const route = await resolve('/distributions/a.b/live')
    expect(route.path).toBe('/distributions/a.b/sample')
    expect(route.meta.tab).toBe('sample')
  })

  it('is the search at the root, with its query', async () => {
    const route = await resolve('/?q=parking&category=mobility')
    expect(route.path).toBe('/')
    expect(route.query).toEqual({ q: 'parking', category: 'mobility' })
  })

  it('has no search list of its own at /datasets', async () => {
    const route = await resolve('/datasets')
    expect(route.matched[0]?.path).toBe('/:path(.*)*')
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
    for (const path of ['/', '/datasets/x', '/distributions/x']) {
      expect((await resolve(path)).meta).not.toHaveProperty('requiresSignIn')
    }
  })

  it('writes a query as the URL schemas do, with commas, slashes and colons readable', () => {
    const router = createAppRouter(createMemoryHistory())
    const location = router.resolve({
      path: '/datasets/a/map',
      query: { layers: 'x,y', map: '13/46.5/11.3', sel: 'x:1' },
    })
    expect(location.fullPath).toBe(
      '/datasets/a/map?layers=x,y&map=13/46.5/11.3&sel=x:1',
    )
  })

  describe('scrolling', () => {
    const at = (path: string, hash = '') => ({ path, hash }) as never
    const scroll = (to: unknown, from: unknown, saved: unknown = null) => {
      const router = createAppRouter(createMemoryHistory())
      const behavior = router.options.scrollBehavior!
      return behavior(to as never, from as never, saved as never)
    }

    it('leaves the page alone when only the query changed', () => {
      expect(scroll(at('/'), at('/'))).toBe(false)
    })

    it('goes to the top of another page and to the anchor of a link that has one', () => {
      expect(scroll(at('/datasets/a/map'), at('/datasets/a'))).toEqual({
        top: 0,
      })
      expect(scroll(at('/datasets/a', '#distributions'), at('/'))).toEqual({
        el: '#distributions',
      })
    })

    it('restores the position of Back', () => {
      const saved = { left: 0, top: 400 }
      expect(scroll(at('/'), at('/datasets/a'), saved)).toBe(saved)
    })
  })
})
