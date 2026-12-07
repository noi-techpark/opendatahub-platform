import {
  Activity,
  Archive,
  Cloud,
  Compass,
  FileText,
  House,
  Lock,
  Navigation,
  Sun,
} from '@lucide/vue'
import type { CollectionTag, TagTone } from 'opendatahub-vue-design'
import type {
  Category,
  CollectionAccess,
  CollectionLifecycle,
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

/** How a collection on request is tagged; open data says nothing. */
export const accessLooks: Partial<
  Record<CollectionAccess, Pick<CollectionTag, 'tone' | 'icon'>>
> = {
  partly: { tone: 'outline', icon: Lock },
  closed: { tone: 'warning', icon: Lock },
}

export const natureIcons: Record<Nature, Component> = {
  static: FileText,
  realtime: Activity,
  archive: Archive,
}

export const lifecycleTones: Record<Lifecycle | CollectionLifecycle, TagTone> =
  {
    supported: 'success',
    beta: 'outline',
    deprecated: 'outline',
    retired: 'muted',
  }

export const healthTones = {
  reachable: 'success',
  unreachable: 'danger',
  unknown: 'muted',
} as const satisfies Record<Health, string>
