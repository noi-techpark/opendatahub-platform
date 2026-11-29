import { useLocale } from '@opendatahub/i18n/vue'
import { ref } from 'vue'
import { loadMapDatasets } from '../dashboard/datasets.ts'
import { createStationFinder } from '../dashboard/stations.ts'
import { schemas } from '@opendatahub/widgets/core'

/**
 * Names for the codes and ids a pin carries, so the person checks "Laurin" and "Museums" rather
 * than `105` and `museums`. A lookup that fails leaves the code or id in place.
 */
export function usePinNames(catalogApiUrl: string) {
  const locale = useLocale()
  const stationNames = ref(new Map<string, string>())
  const datasetTitles = ref(new Map<string, string>())

  async function load(stationType: string | undefined, wantsDatasets: boolean) {
    const base = String(
      schemas['odh-timeseries-chart']?.properties.apiBase?.default ?? '',
    )
    const tasks: Promise<void>[] = []
    if (stationType) {
      tasks.push(
        createStationFinder(base)
          .names(stationType)
          .then((names) => void (stationNames.value = names))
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
