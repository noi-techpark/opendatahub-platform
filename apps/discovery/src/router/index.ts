import { isQueryOnlyChange, urlQuery } from 'opendatahub-vue-design/url-state'
import { AuthCallbackPage, NotFoundPage } from '@opendatahub/ui-shell'
import { createRouter, createWebHistory } from 'vue-router'
import SearchView from '../views/SearchView.vue'

/**
 * Distribution ids contain dots (`parking-stations.bolzano.inventory`); the route takes the whole
 * segment, and the app's nginx serves the shell for it.
 */
export function createAppRouter(history = createWebHistory()) {
  return createRouter({
    history,
    ...urlQuery,
    scrollBehavior: (to, from, saved) => {
      if (saved) return saved
      if (isQueryOnlyChange(to, from)) return false
      return to.hash ? { el: to.hash } : { top: 0 }
    },
    routes: [
      { path: '/', component: SearchView },
      {
        path: '/datasets/:id',
        component: () => import('../views/DatasetView.vue'),
        meta: { tab: 'overview' },
      },
      {
        path: '/datasets/:id/map',
        component: () => import('../views/DatasetView.vue'),
        meta: { tab: 'map' },
      },
      {
        path: '/datasets/:id/request',
        component: () => import('../views/DatasetRequestView.vue'),
      },
      {
        path: '/distributions/:id',
        component: () => import('../views/DistributionView.vue'),
        meta: { tab: 'overview' },
      },
      {
        path: '/distributions/:id/request',
        component: () => import('../views/DistributionRequestView.vue'),
      },
      {
        path: '/distributions/:id/get-data',
        component: () => import('../views/DistributionView.vue'),
        meta: { tab: 'getData' },
      },
      {
        path: '/distributions/:id/map',
        component: () => import('../views/DistributionView.vue'),
        meta: { tab: 'map' },
      },
      {
        path: '/distributions/:id/schema',
        component: () => import('../views/DistributionView.vue'),
        meta: { tab: 'schema' },
      },
      {
        path: '/distributions/:id/sample',
        component: () => import('../views/DistributionView.vue'),
        meta: { tab: 'sample' },
      },
      {
        path: '/distributions/:id/live',
        redirect: (to) =>
          `/distributions/${encodeURIComponent(String(to.params.id))}/sample`,
      },
      {
        path: '/providers/:id',
        component: () => import('../views/ProviderView.vue'),
      },
      {
        path: '/changelog',
        component: () => import('../views/ChangelogView.vue'),
      },
      {
        path: '/changelog/:id',
        component: () => import('../views/ChangelogEntryView.vue'),
      },
      { path: '/auth/callback', component: AuthCallbackPage },
      // The "Sign up" link of pages outside the apps, such as the website's search element.
      {
        path: '/register',
        component: () => import('../views/RegisterView.vue'),
      },
      { path: '/:path(.*)*', component: NotFoundPage },
    ],
  })
}
