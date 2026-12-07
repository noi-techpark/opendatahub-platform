import { useLocale } from '@opendatahub/i18n/vue'
import { ref } from 'vue'
import { loadMapCollections } from '../dashboard/collections.ts'
import { createStationFinder } from '../dashboard/stations.ts'

/**
 * Names for the codes and ids a pin carries, so the person checks "Laurin" and "Museums" rather
 * than `105` and `museums`. A lookup that fails leaves the code or id in place. Stations are named
 * by `<station type>/<code>`, because codes are only unique within their type.
 */
export function usePinNames(
  catalogApiUrl: string,
  timeseriesApiUrl: string | undefined,
) {
  const locale = useLocale()
  const stationNames = ref(new Map<string, string>())
  const collectionTitles = ref(new Map<string, string>())

  async function load(stationTypes: string[], wantsCollections: boolean) {
    const tasks: Promise<void>[] = []
    // Without a timeseries API the stations keep their codes.
    const finder = timeseriesApiUrl
      ? createStationFinder(timeseriesApiUrl)
      : undefined
    for (const stationType of stationTypes) {
      if (!finder) break
      tasks.push(
        finder
          .names(stationType)
          .then(
            (names) =>
              void (stationNames.value = new Map([
                ...stationNames.value,
                ...[...names].map(
                  ([code, name]) => [`${stationType}/${code}`, name] as const,
                ),
              ])),
          )
          .catch(() => undefined),
      )
    }
    if (wantsCollections) {
      tasks.push(
        loadMapCollections(catalogApiUrl, locale.current.value)
          .then(
            (list) =>
              void (collectionTitles.value = new Map(
                list.map((d) => [d.id, d.title]),
              )),
          )
          .catch(() => undefined),
      )
    }
    await Promise.all(tasks)
  }

  return { stationNames, collectionTitles, load }
}
