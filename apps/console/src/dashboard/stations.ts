import { parseStations, stationsUrl } from '@opendatahub/widgets/core'
import type { Station } from '@opendatahub/widgets/core'

export const STATION_PAGE = 200

type Get = (url: string) => Promise<Response>

/**
 * The stations of one type for the chart's station picker. One request lists up to a page of them,
 * and the person's search is answered from that list; a type with more stations than a page asks
 * the API instead, because the public API allows few requests.
 */
export function createStationFinder(
  apiBase: string,
  get: Get = (url) => fetch(url),
) {
  const pages = new Map<string, Promise<Station[]>>()

  async function read(url: string): Promise<Station[]> {
    const response = await get(url)
    if (!response.ok)
      throw new Error(`The timeseries API answered ${response.status}.`)
    return parseStations(await response.json())
  }

  function page(type: string): Promise<Station[]> {
    let pending = pages.get(type)
    if (!pending) {
      pending = read(stationsUrl(apiBase, type, '', STATION_PAGE))
      pages.set(type, pending)
      pending.catch(() => pages.delete(type))
    }
    return pending
  }

  return {
    /** The stations whose name contains `text`, at most `limit`. */
    async search(type: string, text: string, limit = 20): Promise<Station[]> {
      const all = await page(type)
      const needle = text.trim().toLowerCase()
      if (all.length < STATION_PAGE) {
        return all
          .filter((station) => station.sname.toLowerCase().includes(needle))
          .slice(0, limit)
      }
      return read(stationsUrl(apiBase, type, text, limit))
    },
    /** The names of the stations of a type that the first page knows, by code. */
    async names(type: string): Promise<Map<string, string>> {
      const all = await page(type)
      return new Map(all.map((station) => [station.scode, station.sname]))
    },
  }
}
