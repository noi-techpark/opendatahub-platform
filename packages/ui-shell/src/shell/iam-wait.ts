import type { InjectionKey } from 'vue'

/**
 * How long a page waits for IAM's answer about the person before it settles for what it has: the
 * `ssoTimeoutMs` of the runtime configuration, provided by the shell to the pages inside it.
 */
export const iamWaitKey: InjectionKey<number> = Symbol('opendatahub-iam-wait')
