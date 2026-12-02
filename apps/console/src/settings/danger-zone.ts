/** The id of the Danger zone section of the profile page, its anchor in links. */
export const DANGER_ZONE_ID = 'danger-zone'

/** The query parameter that carries the store link to open again once store widgets are on. */
export const RETURN_PARAMETER = 'return'

/** The Danger zone of the profile page, with the store link to come back to when there is one. */
export function dangerZoneHref(returnTo?: string): string {
  const query = returnTo
    ? `?${new URLSearchParams({ [RETURN_PARAMETER]: returnTo })}`
    : ''
  return `/profile${query}#${DANGER_ZONE_ID}`
}
