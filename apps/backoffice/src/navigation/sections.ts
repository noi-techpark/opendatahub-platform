import type { AccountNavGroup } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { allows, type Role } from '../access/roles.ts'

export interface Section {
  id: string
  group: 'catalog' | 'pipelines'
  /** The first page of the section; the section is current for every path below `prefix`. */
  path: string
  prefix: string
  labelKey: MessageKey
  role: Role
}

const pipelines = '/catalog/pipelines'

/** The sections of the catalog module, in the order the navigation lists them. */
export const sections: readonly Section[] = [
  {
    id: 'datasets',
    group: 'catalog',
    path: '/catalog/datasets',
    prefix: '/catalog/datasets',
    labelKey: 'backoffice.catalog.sections.datasets',
    role: 'catalog-editor',
  },
  {
    id: 'distributions',
    group: 'catalog',
    path: '/catalog/distributions',
    prefix: '/catalog/distributions',
    labelKey: 'backoffice.catalog.sections.distributions',
    role: 'catalog-editor',
  },
  {
    id: 'providers',
    group: 'catalog',
    path: '/catalog/providers',
    prefix: '/catalog/providers',
    labelKey: 'backoffice.catalog.sections.providers',
    role: 'catalog-editor',
  },
  {
    id: 'data-services',
    group: 'catalog',
    path: '/catalog/data-services',
    prefix: '/catalog/data-services',
    labelKey: 'backoffice.catalog.sections.dataServices',
    role: 'catalog-editor',
  },
  {
    id: 'tools',
    group: 'catalog',
    path: '/catalog/tools',
    prefix: '/catalog/tools',
    labelKey: 'backoffice.catalog.sections.tools',
    role: 'catalog-editor',
  },
  {
    id: 'timeseries',
    group: 'catalog',
    path: '/catalog/timeseries',
    prefix: '/catalog/timeseries',
    labelKey: 'backoffice.catalog.sections.timeseries',
    role: 'catalog-editor',
  },
  {
    id: 'changelog',
    group: 'catalog',
    path: '/catalog/changelog',
    prefix: '/catalog/changelog',
    labelKey: 'backoffice.catalog.sections.changelog',
    role: 'catalog-editor',
  },
  {
    id: 'flows',
    group: 'pipelines',
    path: `${pipelines}/flows`,
    prefix: `${pipelines}/flows`,
    labelKey: 'backoffice.pipelines.titles.flows',
    role: 'pipeline-viewer',
  },
  {
    id: 'bindings',
    group: 'pipelines',
    path: `${pipelines}/bindings`,
    prefix: `${pipelines}/bindings`,
    labelKey: 'backoffice.pipelines.titles.bindings',
    role: 'pipeline-viewer',
  },
  {
    id: 'pipeline-distributions',
    group: 'pipelines',
    path: `${pipelines}/distributions`,
    prefix: `${pipelines}/distributions`,
    labelKey: 'backoffice.pipelines.titles.distributions',
    role: 'pipeline-viewer',
  },
  {
    id: 'runs',
    group: 'pipelines',
    path: `${pipelines}/runs`,
    prefix: `${pipelines}/runs`,
    labelKey: 'backoffice.pipelines.titles.runs',
    role: 'pipeline-viewer',
  },
  {
    id: 'queues',
    group: 'pipelines',
    path: `${pipelines}/queues`,
    prefix: `${pipelines}/queues`,
    labelKey: 'backoffice.pipelines.titles.queues',
    role: 'pipeline-viewer',
  },
  {
    id: 'scripts',
    group: 'pipelines',
    path: `${pipelines}/scripts`,
    prefix: `${pipelines}/scripts`,
    labelKey: 'backoffice.pipelines.titles.scripts',
    role: 'pipeline-viewer',
  },
]

const groupKeys: Record<Section['group'], MessageKey> = {
  catalog: 'backoffice.catalog.groups.catalog',
  pipelines: 'backoffice.catalog.groups.pipelines',
}

export function sectionsFor(held: readonly string[]): Section[] {
  return sections.filter((section) => allows(held, section.role))
}

export function firstSection(held: readonly string[]): Section | undefined {
  return sectionsFor(held)[0]
}

export function sectionOf(path: string): Section | undefined {
  return sections.find((section) => path.startsWith(section.prefix))
}

/**
 * The module navigation as data, in the shape of the design system's account sidebar: one group
 * per area, only the sections the roles allow, the one the path belongs to marked current.
 */
export function navGroups(
  held: readonly string[],
  path: string,
  t: (key: MessageKey) => string,
): AccountNavGroup[] {
  const current = sectionOf(path)
  return (['catalog', 'pipelines'] as const)
    .map((group) => ({
      id: group,
      label: t(groupKeys[group]),
      items: sectionsFor(held)
        .filter((section) => section.group === group)
        .map((section) => ({
          id: section.id,
          label: t(section.labelKey),
          to: section.path,
          current: section.id === current?.id,
        })),
    }))
    .filter((group) => group.items.length > 0)
}
