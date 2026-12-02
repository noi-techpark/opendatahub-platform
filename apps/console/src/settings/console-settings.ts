import type { UserData } from '@opendatahub/api'

/** The IAM user data namespace of the person's console settings. */
export const SETTINGS_NAMESPACE = 'console.settings'

/**
 * The value of user data `console.settings`. Only the person's own session writes it
 * (`PUT /v1/me/data`), so IAM's ETag tells concurrent tabs apart and `updatedAt` says when.
 */
export interface ConsoleSettingsDoc {
  schema: 1
  updatedAt: string
  /** The person runs widgets of the webcomponent store (docs/adr/0001); off unless they chose it. */
  storeWidgets: boolean
}

export interface ConsoleSettings {
  storeWidgets: boolean
}

export const defaultSettings: ConsoleSettings = { storeWidgets: false }

/** Anything but an explicit `true` keeps store widgets off: a damaged document never opts in. */
export function parseSettings(data: UserData | undefined): ConsoleSettings {
  return { storeWidgets: data?.storeWidgets === true }
}

/**
 * The document to write: the stored one with the changed settings, so keys a later console added
 * survive an older one's write.
 */
export function settingsDocument(
  stored: UserData | undefined,
  settings: ConsoleSettings,
  now: Date,
): ConsoleSettingsDoc & UserData {
  return {
    ...stored,
    schema: 1,
    updatedAt: now.toISOString(),
    storeWidgets: settings.storeWidgets,
  }
}
