import { isQueryOnlyChange, urlQuery } from 'opendatahub-vue-design/url-state'
import type { Session } from '@opendatahub/auth'
import type { Identity } from '@opendatahub/identity'
import { AuthCallbackPage } from '@opendatahub/ui-shell'
import {
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type Router,
  type RouterHistory,
} from 'vue-router'
import { allows, catalogRoles } from '../access/roles.ts'
import NotFoundView from '../views/NotFoundView.vue'
import { firstSection } from '../navigation/sections.ts'
import { catalogRoutes } from './catalog.ts'
import { denialOf, type Denial } from './denial.ts'
import './meta.ts'
import { pipelinesRoutes } from './pipelines.ts'
import { forgetReload, reloadOnce } from './reload.ts'

// What a browser says when a lazily loaded route's file could not be fetched.
const chunkFailure =
  /dynamically imported module|Importing a module script failed|Unable to preload CSS/i

const pending = new WeakMap<Router, number>()

/** Whether a navigation of the router has started and not ended, which a failed file belongs to. */
export function isNavigating(router: Router): boolean {
  return (pending.get(router) ?? 0) > 0
}

export function createAppRouter(
  session: Pick<Session, 'signedIn'>,
  identity: Pick<Identity, 'access'>,
  history: RouterHistory = createWebHistory(),
  reload: (path: string) => void = (path) => window.location.assign(path),
) {
  const router = createRouter({
    history,
    ...urlQuery,
    scrollBehavior: (to, from, saved) =>
      saved ??
      (isQueryOnlyChange(to, from)
        ? false
        : to.hash
          ? { el: to.hash }
          : { top: 0 }),
    routes: [
      { path: '/', redirect: '/catalog' },
      {
        path: '/catalog',
        children: [
          {
            path: '',
            name: 'catalog',
            component: { render: () => null },
            meta: { requiresSignIn: true },
          },
          ...catalogRoutes,
          ...pipelinesRoutes,
        ],
      },
      {
        path: '/auth/callback',
        component: AuthCallbackPage,
        meta: { frame: 'site' },
      },
      { path: '/:path(.*)*', component: NotFoundView },
    ],
  })

  const count = (change: number) =>
    pending.set(router, Math.max(0, (pending.get(router) ?? 0) + change))
  router.beforeEach(() => {
    count(1)
  })
  router.afterEach((to, _from, failure) => {
    count(-1)
    if (!failure) forgetReload(to.fullPath)
  })

  // A decision belongs to the navigation that made it: one that is replaced while it waits for
  // the access must not publish its denial for the page the next one opens.
  const decisions = new WeakMap<object, Denial | null>()
  const denial = denialOf(router)
  router.afterEach((to, _from, failure) => {
    if (!failure) denial.value = decisions.get(to) ?? null
  })

  // What a person may open, from the roles IAM gives: a path to go to instead, or true.
  async function decide(to: RouteLocationNormalized): Promise<string | true> {
    if (identity.access.status.get() !== 'ready') await identity.access.load()
    if (identity.access.status.get() === 'error') {
      decisions.set(to, { reason: 'unavailable' })
      return true
    }
    const held = catalogRoles(identity.access.data.get())
    if (!held.length) {
      decisions.set(to, { reason: 'none' })
      return true
    }
    if (to.name === 'catalog') {
      const landing = firstSection(held)
      if (landing) return landing.path
      decisions.set(to, { reason: 'none' })
      return true
    }
    const needed = to.meta.role
    if (needed && !allows(held, needed)) {
      decisions.set(to, { reason: 'role', role: needed })
    }
    return true
  }

  // A route whose roles were decided, by its guard or after the session was held.
  const decided = new WeakSet<RouteLocationNormalized>()

  // A signed-out visitor is shown the sign-in page by the app, and never sent to Keycloak unasked.
  router.beforeEach((to) => {
    if (!to.meta.requiresSignIn || !session.signedIn.get()) return true
    decided.add(to)
    return decide(to)
  })

  // A page drawn from a hint, or before the check found a session, decides once the session is held:
  // the roles are read then, and the page the person was sent to is opened. That covers the page that
  // is open and the one a navigation was still opening when the session came.
  function decideAfterSignIn(to: RouteLocationNormalized): void {
    if (decided.has(to) || !to.meta.requiresSignIn) return
    if (!session.signedIn.get()) return
    decided.add(to)
    void decide(to).then((result) => {
      if (router.currentRoute.value !== to) return
      if (result === true) denial.value = decisions.get(to) ?? null
      else void router.replace(result)
    })
  }
  session.signedIn.subscribe(() => decideAfterSignIn(router.currentRoute.value))
  router.afterEach((to, _from, failure) => {
    if (!failure) decideAfterSignIn(to)
  })

  // A route's file that fails to load (a network change, a deploy replacing the files) would leave
  // the page where it was, on the callback page after a sign-in. The session survives a reload,
  // which asks Keycloak for it again, so the target is loaded afresh.
  router.onError((error, to) => {
    count(-1)
    if (
      chunkFailure.test(String((error as Error)?.message)) &&
      reloadOnce(to.fullPath)
    ) {
      reload(to.fullPath)
      return
    }
    console.error(error)
  })

  return router
}
