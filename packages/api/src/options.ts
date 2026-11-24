export interface ClientOptions {
  /** The authenticated fetch of `@opendatahub/auth`; anonymous when omitted. */
  fetch?: typeof fetch
}
