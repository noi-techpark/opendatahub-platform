import { useSession } from '@opendatahub/auth/vue'
import type { Options } from '@opendatahub/widgets/core'
import { useAppContext } from '../context.ts'
import type { TokenApi, WebcomponentManifest } from '../dashboard/types.ts'

/**
 * What the console gives a trusted element and nothing else: the options only an embedder may set,
 * which never come from a document or a link, and the person's token for the API it declares.
 */
export function useTrustedElement() {
  const { config } = useAppContext()
  const session = useSession()
  // The catalog's read API; the engine beside it under /orchestrator/ never gets the token.
  const tokenApis: Record<TokenApi, string> = {
    catalog: `${config.catalogApiUrl.replace(/\/$/, '')}/v1/`,
  }

  const embedderOptions = (manifest: WebcomponentManifest): Options =>
    manifest.embedderOptions?.(config) ?? {}

  /**
   * The element's `fetcher`: the session's `fetch`, which adds the person's current token to the
   * requests under the declared API's path and to nothing else, and renews it on a 401. Nothing for an
   * element that declares no API.
   */
  const fetcherFor = (
    manifest: WebcomponentManifest,
  ): typeof fetch | undefined =>
    manifest.token ? session.fetchFor(tokenApis[manifest.token]) : undefined

  return { embedderOptions, fetcherFor }
}
