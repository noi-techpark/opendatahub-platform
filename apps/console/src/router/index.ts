import { isQueryOnlyChange, urlQuery } from 'opendatahub-vue-design/url-state'
import { AuthCallbackPage } from '@opendatahub/ui-shell'
import { createRouter, createWebHistory } from 'vue-router'
import type { Section } from '../nav/sections.ts'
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

const meta = (section: Section) => ({ requiresSignIn: true, section })

export function createAppRouter() {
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
        component: AuthCallbackPage,
        meta: { frame: 'site' },
      },
      { path: '/:path(.*)*', component: NotFoundView },
    ],
  })

  return router
}
