import { useLocale } from '@opendatahub/i18n/vue'
import { ref } from 'vue'
import { loadMapDatasets } from '../dashboard/datasets.ts'
import { createStationFinder } from '../dashboard/stations.ts'
import { schemas } from '@opendatahub/widgets/core'

/**
 * Names for the codes and ids a pin carries, so the person checks "Laurin" and "Museums" rather
 * than `105` and `museums`. A lookup that fails leaves the code or id in place. Stations are named
 * by `<station type>/<code>`, because codes are only unique within their type.
 */
export function usePinNames(catalogApiUrl: string) {
  const locale = useLocale()
  const stationNames = ref(new Map<string, string>())
  const datasetTitles = ref(new Map<string, string>())

  async function load(stationTypes: string[], wantsDatasets: boolean) {
    const base = String(
      schemas['odh-timeseries-chart']?.properties.apiBase?.default ?? '',
    )
    const tasks: Promise<void>[] = []
    const finder = createStationFinder(base)
    for (const stationType of stationTypes) {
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
    if (wantsDatasets) {
      tasks.push(
        loadMapDatasets(catalogApiUrl, locale.current.value)
          .then(
            (list) =>
              void (datasetTitles.value = new Map(
                list.map((d) => [d.id, d.title]),
              )),
          )
          .catch(() => undefined),
      )
    }
    await Promise.all(tasks)
  }

  return { stationNames, datasetTitles, load }
}
