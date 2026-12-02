import { isQueryOnlyChange, urlQuery } from 'opendatahub-vue-design/url-state'
import type { Session } from '@opendatahub/auth'
import { createRouter, createWebHistory } from 'vue-router'
import type { Section } from '../nav/sections.ts'
import CallbackView from '../views/CallbackView.vue'
import ConfirmEmailView from '../views/ConfirmEmailView.vue'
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

// Set while a silent sign-in for this pin link is out, so coming back signed out does not ask again.
const pinResumeKey = 'opendatahub-pin-resume'

function pinResumeTried(path: string): boolean {
  try {
    const tried = sessionStorage.getItem(pinResumeKey) === path
    if (tried) sessionStorage.removeItem(pinResumeKey)
    return tried
  } catch {
    return true
  }
}

const meta = (section: Section) => ({ requiresSignIn: true, section })

export function createAppRouter(session: Pick<Session, 'signedIn' | 'resume'>) {
  const router = createRouter({
    history: createWebHistory(),
    ...urlQuery,
    scrollBehavior: (to, from, saved) =>
      saved ??
      (isQueryOnlyChange(to, from)
        ? false
        : // A pin link's fragment holds its parameters, not an anchor.
          to.hash && to.path !== '/pin'
          ? { el: to.hash }
          : { top: 0 }),
    routes: [
      // A pin link, and an "Add to console" link of the webcomponent store, are "Add widget" with a
      // widget already chosen, so they are the dashboard under another address (one route, so the
      // page is not mounted again when the address is cleaned).
      {
        path: '/',
        alias: ['/pin', '/add'],
        component: OverviewView,
        meta: meta('overview'),
      },
      { path: '/profile', component: ProfileView, meta: meta('profile') },
      {
        path: '/profile/confirm-email',
        component: ConfirmEmailView,
        meta: meta('profile'),
      },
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
    // A pin link is open to a signed-out visitor, who sees what is being pinned before signing in. A
    // new tab holds no session of its own, so Keycloak is asked once, without a page, first.
    if (to.path === '/pin') {
      if (session.signedIn.get() || pinResumeTried(to.fullPath)) return true
      try {
        sessionStorage.setItem(pinResumeKey, to.fullPath)
      } catch {
        return true
      }
      const leaving = await session.resume(to.fullPath)
      if (!leaving) pinResumeTried(to.fullPath)
      return !leaving
    }
    if (!to.meta.requiresSignIn || session.signedIn.get()) return true
    return !(await session.resume(to.fullPath))
  })

  return router
}
