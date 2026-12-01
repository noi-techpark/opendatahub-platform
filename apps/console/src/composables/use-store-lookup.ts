import { computed } from 'vue'
import { useAppContext } from '../context.ts'
import { lookupStoreWidget } from '../dashboard/store-api.ts'
import type { StoreLookup } from '../dashboard/store-api.ts'

const lookups = new Map<string, Promise<StoreLookup>>()

/**
 * The store's descriptors of the versions on the dashboard, each read once per page: every frame
 * and the add flow of one version share the answer. A failed read is tried again next time.
 */
export function useStoreLookup() {
  const { config } = useAppContext()
  const settings = config.storeWidgets

  const enabled = computed(() => settings !== undefined)

  function lookup(id: string, version: string): Promise<StoreLookup> {
    if (!settings) {
      return Promise.resolve({ ok: false, failure: 'unreachable' })
    }
    const key = `${id}@${version}`
    const known = lookups.get(key)
    if (known) return known
    const pending = lookupStoreWidget(
      {
        apiUrl: settings.apiUrl,
        origins: settings.origins,
        requireHttps: config.environment !== 'local',
      },
      id,
      version,
    ).then((result) => {
      if (!result.ok) lookups.delete(key)
      return result
    })
    lookups.set(key, pending)
    return pending
  }

  return { enabled, settings, lookup }
}
