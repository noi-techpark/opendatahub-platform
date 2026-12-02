/** A component's uuid in a webcomponent store. */
export const storeId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A version tag of a store component. */
export const storeVersion = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/
