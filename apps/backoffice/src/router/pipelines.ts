import type { RouteRecordRaw } from 'vue-router'

const viewer = { requiresSignIn: true, role: 'pipeline-viewer' } as const
const author = { requiresSignIn: true, role: 'pipeline-author' } as const

/**
 * The Pipelines area, under `/catalog/pipelines/`. Opening a flow, a script or a binding needs the
 * viewer role, which shows it read-only; creating one needs the author.
 */
export const pipelinesRoutes: RouteRecordRaw[] = [
  { path: 'pipelines', redirect: '/catalog/pipelines/flows' },
  {
    path: 'pipelines/runs',
    component: () => import('../views/pipelines/RunsView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.runs' },
  },
  {
    path: 'pipelines/runs/:runId',
    component: () => import('../views/pipelines/RunsDetailView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.run' },
  },
  {
    path: 'pipelines/queues',
    component: () => import('../views/pipelines/QueuesView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.queues' },
  },
  {
    path: 'pipelines/bindings',
    component: () => import('../views/pipelines/BindingsView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.bindings' },
  },
  {
    path: 'pipelines/bindings/new',
    component: () => import('../views/pipelines/BindingsEditView.vue'),
    meta: { ...author, titleKey: 'backoffice.pipelines.titles.newBinding' },
  },
  {
    path: 'pipelines/bindings/:bindingId',
    component: () => import('../views/pipelines/BindingsEditView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.binding' },
  },
  {
    path: 'pipelines/flows',
    component: () => import('../views/pipelines/FlowsView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.flows' },
  },
  {
    path: 'pipelines/flows/new',
    component: () => import('../views/pipelines/FlowEditView.vue'),
    meta: { ...author, titleKey: 'backoffice.pipelines.titles.newFlow' },
  },
  {
    path: 'pipelines/flows/:flow',
    component: () => import('../views/pipelines/FlowsDetailView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.flow' },
  },
  {
    path: 'pipelines/flows/:flow/edit',
    component: () => import('../views/pipelines/FlowEditView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.editFlow' },
  },
  {
    path: 'pipelines/distributions',
    component: () => import('../views/pipelines/DistributionsView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.distributions' },
  },
  {
    path: 'pipelines/scripts',
    component: () => import('../views/pipelines/ScriptsView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.scripts' },
  },
  {
    path: 'pipelines/scripts/new',
    component: () => import('../views/pipelines/ScriptEditView.vue'),
    meta: { ...author, titleKey: 'backoffice.pipelines.titles.newScript' },
  },
  {
    path: 'pipelines/scripts/:script',
    component: () => import('../views/pipelines/ScriptsDetailView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.script' },
  },
  {
    path: 'pipelines/scripts/:script/edit',
    component: () => import('../views/pipelines/ScriptEditView.vue'),
    meta: { ...viewer, titleKey: 'backoffice.pipelines.titles.editScript' },
  },
]
