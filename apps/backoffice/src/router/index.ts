import type { Session } from '@opendatahub/auth'
import type { Identity } from '@opendatahub/identity'
import { NotFoundPage } from '@opendatahub/ui-shell'
import {
  createRouter,
  createWebHistory,
  type Router,
  type RouterHistory,
} from 'vue-router'
import { allows, catalogRoles } from '../access/roles.ts'
import CatalogLayout from '../views/CatalogLayout.vue'
import CallbackView from '../views/CallbackView.vue'
import { firstSection } from '../navigation/sections.ts'
import { catalogRoutes } from './catalog.ts'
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
    routes: [
      { path: '/', redirect: '/catalog' },
      {
        path: '/catalog',
        component: CatalogLayout,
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
        path: '/no-access',
        component: () => import('../views/NoAccessView.vue'),
        meta: { requiresSignIn: true, titleKey: 'backoffice.noAccess.title' },
      },
      { path: '/auth/callback', component: CallbackView },
      { path: '/:path(.*)*', component: NotFoundPage },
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

  router.beforeEach(async (to) => {
    if (!to.meta.requiresSignIn) return true
    if (!session.signedIn.get()) return !(await session.resume(to.fullPath))
    if (to.path === '/no-access') return true
    if (identity.access.status.get() !== 'ready') await identity.access.load()
    if (identity.access.status.get() === 'error') {
      return {
        path: '/no-access',
        query: { reason: 'unavailable', from: to.fullPath },
      }
    }
    const held = catalogRoles(identity.access.data.get())
    if (!held.length)
      return { path: '/no-access', query: { from: to.fullPath } }
    if (to.name === 'catalog') {
      const landing = firstSection(held)
      return landing ? landing.path : { path: '/no-access' }
    }
    const needed = to.meta.role
    if (needed && !allows(held, needed)) {
      return { path: '/no-access', query: { role: needed, from: to.fullPath } }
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
