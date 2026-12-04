import type { RouteRecordRaw } from 'vue-router'

const editor = { requiresSignIn: true, role: 'catalog-editor' } as const

/** The catalog module's pages; every one of them writes or reads admin data as `catalog-editor`. */
export const catalogRoutes: RouteRecordRaw[] = [
  {
    path: 'collections',
    component: () => import('../views/catalog/CollectionsView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.collections.title' },
  },
  {
    path: 'collections/new',
    component: () => import('../views/catalog/CollectionEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.collections.newTitle' },
  },
  {
    path: 'collections/:id',
    component: () => import('../views/catalog/CollectionEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.collections.editTitle' },
  },
  {
    path: 'datasets',
    component: () => import('../views/catalog/DatasetsView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.datasets.title' },
  },
  {
    path: 'datasets/new',
    component: () => import('../views/catalog/DatasetEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.datasets.newTitle' },
  },
  {
    path: 'datasets/:id',
    component: () => import('../views/catalog/DatasetEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.datasets.editTitle' },
  },
  {
    path: 'providers',
    component: () => import('../views/catalog/ProvidersView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.providers.title' },
  },
  {
    path: 'providers/new',
    component: () => import('../views/catalog/ProviderEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.providers.newTitle' },
  },
  {
    path: 'providers/:id',
    component: () => import('../views/catalog/ProviderEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.providers.editTitle' },
  },
  {
    path: 'data-services',
    component: () => import('../views/catalog/DataServicesView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.dataServices.title' },
  },
  {
    path: 'data-services/new',
    component: () => import('../views/catalog/DataServiceEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.dataServices.newTitle' },
  },
  {
    path: 'data-services/:id',
    component: () => import('../views/catalog/DataServiceEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.dataServices.editTitle' },
  },
  {
    path: 'tools',
    component: () => import('../views/catalog/ToolsView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.tools.title' },
  },
  {
    path: 'tools/new',
    component: () => import('../views/catalog/ToolEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.tools.newTitle' },
  },
  {
    path: 'tools/:id',
    component: () => import('../views/catalog/ToolEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.catalog.tools.editTitle' },
  },
  {
    path: 'timeseries',
    component: () => import('../views/catalog/TimeseriesIndexView.vue'),
    meta: { ...editor, titleKey: 'backoffice.pipelines.timeseriesIndex.title' },
  },
  {
    path: 'changelog',
    component: () => import('../views/catalog/ChangelogView.vue'),
    meta: { ...editor, titleKey: 'backoffice.changelog.title' },
  },
  {
    path: 'changelog/new',
    component: () => import('../views/catalog/ChangelogEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.changelog.newTitle' },
  },
  {
    path: 'changelog/:id',
    component: () => import('../views/catalog/ChangelogEditView.vue'),
    meta: { ...editor, titleKey: 'backoffice.changelog.editTitle' },
  },
]
