import type { MessageKey } from '@opendatahub/i18n'
import type { TagTone } from '@odh/design-system'
import type {
  Category,
  EnhancementStatus,
  Health,
  Language,
  Lifecycle,
  Nature,
  Probe,
  StandardName,
} from '../api/types.ts'

const area = 'backoffice.catalog'

export const standardKeys: Record<StandardName, MessageKey> = {
  'opendatahub-content': `${area}.standards.opendatahub-content`,
  'opendatahub-timeseries': `${area}.standards.opendatahub-timeseries`,
  gtfs: `${area}.standards.gtfs`,
  'gtfs-rt': `${area}.standards.gtfs-rt`,
  siri: `${area}.standards.siri`,
  netex: `${area}.standards.netex`,
  gbfs: `${area}.standards.gbfs`,
}

export const natureKeys: Record<Nature, MessageKey> = {
  static: `${area}.natures.static`,
  realtime: `${area}.natures.realtime`,
  archive: `${area}.natures.archive`,
}

export const natureTones: Record<Nature, TagTone> = {
  static: 'outline',
  realtime: 'dark',
  archive: 'muted',
}

export const lifecycleKeys: Record<Lifecycle, MessageKey> = {
  beta: `${area}.lifecycles.beta`,
  supported: `${area}.lifecycles.supported`,
  deprecated: `${area}.lifecycles.deprecated`,
  retired: `${area}.lifecycles.retired`,
}

export const lifecycleTones: Record<Lifecycle, TagTone> = {
  beta: 'warning',
  supported: 'success',
  deprecated: 'warning',
  retired: 'danger',
}

export const healthKeys: Record<Health, MessageKey> = {
  reachable: `${area}.health.reachable`,
  unreachable: `${area}.health.unreachable`,
  unknown: `${area}.health.unknown`,
}

export const healthTones: Record<Health, 'success' | 'danger' | 'muted'> = {
  reachable: 'success',
  unreachable: 'danger',
  unknown: 'muted',
}

export const enhancementKeys: Record<EnhancementStatus, MessageKey> = {
  ok: `${area}.enhancement.ok`,
  partial: `${area}.enhancement.partial`,
  failed: `${area}.enhancement.failed`,
}

export const enhancementTones: Record<
  EnhancementStatus,
  'success' | 'warning' | 'danger'
> = {
  ok: 'success',
  partial: 'warning',
  failed: 'danger',
}

export const categoryKeys: Record<Category, MessageKey> = {
  mobility: `${area}.categories.mobility`,
  tourism: `${area}.categories.tourism`,
  environment: `${area}.categories.environment`,
  agriculture: `${area}.categories.agriculture`,
  municipality: `${area}.categories.municipality`,
}

/** Languages are named in themselves, whatever language the page is in. */
export const languageNames: Record<Language, string> = {
  en: 'English',
  it: 'Italiano',
  de: 'Deutsch',
}

// Same rule as the contract's health: a 2xx or 3xx answer is reachable.
export function probeReachable(probe: Probe) {
  const status = probe.statusCode
  return status !== undefined && status >= 200 && status < 400
}

interface StandardLike {
  name: StandardName
  version?: string
  entity?: string
}

/** The standard with its version and entity, as one line: `GTFS-RT · 2.0 · VehiclePosition`. */
export function standardText(
  standard: StandardLike,
  t: (key: MessageKey) => string,
) {
  return [t(standardKeys[standard.name]), standard.version, standard.entity]
    .filter(Boolean)
    .join(' · ')
}
