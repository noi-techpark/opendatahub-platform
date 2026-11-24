import { Cloud, Compass, House, Navigation, Sun } from '@lucide/vue'
import type { TagTone } from '@odh/design-system'
import type {
  Category,
  DatasetLifecycle,
  Health,
  Lifecycle,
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

// The design system's `stretchedLink`, which it does not export: the link's box covers the card.
export const stretchedLink =
  "after:absolute after:inset-0 after:rounded-control after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
