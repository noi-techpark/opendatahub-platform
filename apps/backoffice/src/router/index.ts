import { isQueryOnlyChange, urlQuery } from 'opendatahub-vue-design/url-state'
import type { Session } from '@opendatahub/auth'
import type { Identity } from '@opendatahub/identity'
import {
  createRouter,
  createWebHistory,
  type Router,
  type RouterHistory,
} from 'vue-router'
import { allows, catalogRoles } from '../access/roles.ts'
import CallbackView from '../views/CallbackView.vue'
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
  session: Pick<Session, 'signedIn' | 'resume'>,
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
        component: CallbackView,
        meta: { frame: 'site' },
      },
      { path: '/:path(.*)*', component: NotFoundView },
    ],
  })

  // A person Keycloak already knows arrives signed in; otherwise the callback page starts the
  // sign-in. When Keycloak cannot be asked the page renders signed out, with the session's notice.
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

  router.beforeEach(async (to) => {
    if (!to.meta.requiresSignIn) return true
    if (!session.signedIn.get()) return !(await session.resume(to.fullPath))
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
  })

  // A route's file that fails to load (a network change, a deploy replacing the files) would leave
  // the page where it was, on the callback page after a sign-in. The session survives a reload,
  // which resumes it through Keycloak, so the target is loaded afresh.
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
