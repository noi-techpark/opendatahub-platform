import type { Session } from '@opendatahub/auth'
import { createRouter, createWebHistory } from 'vue-router'
import type { Section } from '../nav/sections.ts'
import CallbackView from '../views/CallbackView.vue'
import CreateTokenView from '../views/CreateTokenView.vue'
import CredentialsView from '../views/CredentialsView.vue'
import FirstAccessView from '../views/FirstAccessView.vue'
import OverviewView from '../views/OverviewView.vue'
import NotFoundView from '../views/NotFoundView.vue'
import ProfileView from '../views/ProfileView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    requiresSignIn?: boolean
    /** The sidebar item to mark as current. */
    section?: Section
    /**
     * The callback page completes a sign-in once; a frame that changes when the session appears
     * would mount it twice, so it keeps the site frame.
     */
    frame?: 'site'
  }
}

const meta = (section: Section) => ({ requiresSignIn: true, section })

export function createAppRouter(session: Pick<Session, 'signedIn' | 'resume'>) {
  const router = createRouter({
    history: createWebHistory(),
    routes: [
      // A pin link is "Add widget" with a widget already chosen, so it is the dashboard under another
      // address (one route, so the page is not mounted again when the address is cleaned).
      {
        path: '/',
        alias: '/pin',
        component: OverviewView,
        meta: meta('overview'),
      },
      { path: '/profile', component: ProfileView, meta: meta('profile') },
      {
        path: '/credentials',
        component: CredentialsView,
        meta: meta('credentials'),
      },
      {
        path: '/credentials/new',
        component: CreateTokenView,
        meta: meta('credentials'),
      },
      {
        path: '/first-access',
        component: FirstAccessView,
        meta: meta('overview'),
      },
      { path: '/settings', redirect: '/profile' },
      { path: '/tokens', redirect: '/credentials' },
      { path: '/tokens/new', redirect: '/credentials/new' },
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
  router.beforeEach(async (to) => {
    // A pin link is open to a signed-out visitor, who sees what is being pinned before signing in.
    if (to.path === '/pin') return true
    if (!to.meta.requiresSignIn || session.signedIn.get()) return true
    return !(await session.resume(to.fullPath))
  })

  return router
}
