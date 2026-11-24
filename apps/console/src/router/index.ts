import type { Session } from '@opendatahub/auth'
import { NotFoundPage } from '@opendatahub/ui-shell'
import { createRouter, createWebHistory } from 'vue-router'
import CallbackView from '../views/CallbackView.vue'
import OverviewView from '../views/OverviewView.vue'

export function createAppRouter(session: Pick<Session, 'signedIn' | 'resume'>) {
  const router = createRouter({
    history: createWebHistory(),
    routes: [
      {
        path: '/',
        component: OverviewView,
        meta: { requiresSignIn: true },
      },
      { path: '/auth/callback', component: CallbackView },
      { path: '/:path(.*)*', component: NotFoundPage },
    ],
  })

  // A person Keycloak already knows arrives signed in; otherwise the callback page starts the
  // sign-in. When Keycloak cannot be asked the page renders signed out, with the session's notice.
  router.beforeEach(async (to) => {
    if (!to.meta.requiresSignIn || session.signedIn.get()) return true
    return !(await session.resume(to.fullPath))
  })

  return router
}
