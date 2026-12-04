import { isQueryOnlyChange, urlQuery } from 'opendatahub-vue-design/url-state'
import { AuthCallbackPage, NotFoundPage } from '@opendatahub/ui-shell'
import { createRouter, createWebHistory } from 'vue-router'
import SearchView from '../views/SearchView.vue'

/**
 * Dataset ids contain dots (`parking-stations.bolzano.inventory`); the route takes the whole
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
        path: '/collections/:id',
        component: () => import('../views/CollectionView.vue'),
        meta: { tab: 'overview' },
      },
      {
        path: '/collections/:id/map',
        component: () => import('../views/CollectionView.vue'),
        meta: { tab: 'map' },
      },
      {
        path: '/collections/:id/request',
        component: () => import('../views/CollectionRequestView.vue'),
      },
      {
        path: '/datasets/:id',
        component: () => import('../views/DatasetView.vue'),
        meta: { tab: 'overview' },
      },
      {
        path: '/datasets/:id/request',
        component: () => import('../views/DatasetRequestView.vue'),
      },
      {
        path: '/datasets/:id/get-data',
        component: () => import('../views/DatasetView.vue'),
        meta: { tab: 'getData' },
      },
      {
        path: '/datasets/:id/map',
        component: () => import('../views/DatasetView.vue'),
        meta: { tab: 'map' },
      },
      {
        path: '/datasets/:id/schema',
        component: () => import('../views/DatasetView.vue'),
        meta: { tab: 'schema' },
      },
      {
        path: '/datasets/:id/sample',
        component: () => import('../views/DatasetView.vue'),
        meta: { tab: 'sample' },
      },
      {
        path: '/datasets/:id/live',
        redirect: (to) =>
          `/datasets/${encodeURIComponent(String(to.params.id))}/sample`,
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
