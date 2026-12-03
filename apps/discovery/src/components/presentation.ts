import {
  Activity,
  Archive,
  Cloud,
  Compass,
  FileText,
  House,
  Navigation,
  Sun,
} from '@lucide/vue'
import type { TagTone } from 'opendatahub-vue-design'
import type {
  Category,
  DatasetLifecycle,
  Health,
  Lifecycle,
  Nature,
} from '@opendatahub/catalog-ui'
import type { Component } from 'vue'

/** The icon of each category; the list is fixed by the catalog (ADR 0030). */
export const categoryIcons: Record<Category, Component> = {
  mobility: Navigation,
  tourism: Compass,
  environment: Cloud,
  agriculture: Sun,
  municipality: House,
}

export const natureIcons: Record<Nature, Component> = {
  static: FileText,
  realtime: Activity,
  archive: Archive,
}

export const lifecycleTones: Record<Lifecycle | DatasetLifecycle, TagTone> = {
  supported: 'success',
  beta: 'warning',
  deprecated: 'danger',
  retired: 'muted',
}

export const healthTones = {
  reachable: 'success',
  unreachable: 'danger',
  unknown: 'muted',
} as const satisfies Record<Health, string>
