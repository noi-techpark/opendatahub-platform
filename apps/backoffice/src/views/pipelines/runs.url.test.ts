import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import {
  defaultFilter,
  isDefaultFilter,
} from '../../composables/engine-filters.ts'
import { runFilter, runsPatch, runsQuery, runsUrl } from './runs.url.ts'

describe('the URL of the runs list', () => {
  it('opens on the failed runs nobody dismissed, with no query', () => {
    const filter = runFilter(runsUrl.read(''))
    expect(filter).toEqual(defaultFilter())
    expect(isDefaultFilter(filter)).toBe(true)
    expect(serialize(runsUrl.write(runsUrl.defaults()))).toBe('')
    expect(serialize(runsUrl.write(runsPatch(defaultFilter())))).toBe('')
  })

  it('reads and writes the same link and keeps what is not its own', () => {
    const link =
      'utm_source=mail&status=failed,cancelled&dismissed=all&flow=content&distribution=museums.pois&dataset=museums&trigger=schedule&since=24h'
    const state = runsUrl.read(link)
    expect(runFilter(state)).toEqual({
      flow: 'content',
      distributionId: 'museums.pois',
      datasetId: 'museums',
      trigger: 'schedule',
      status: ['failed', 'cancelled'],
      hideDismissed: false,
      since: '24h',
    })
    expect(serialize(runsUrl.write(state, link))).toBe(link)
  })

  it('tells every status from the default one', () => {
    const everything = { ...defaultFilter(), status: [], hideDismissed: false }
    const written = serialize(runsUrl.write(runsPatch(everything)))
    expect(written).toBe('status=&dismissed=all')
    const back = runFilter(runsUrl.read(written))
    expect(back).toEqual(everything)
    expect(isDefaultFilter(back)).toBe(false)
  })

  it('drops unknown statuses, presets and triggers', () => {
    expect(
      runFilter(
        runsUrl.read(
          '?status=failed,bogus&since=forever&trigger=bogus&dismissed=nope',
        ),
      ),
    ).toEqual({ ...defaultFilter(), status: ['failed'] })
  })

  it('reads a status that is no status as the default, not as every status', () => {
    expect(runFilter(runsUrl.read('?status=bogus')).status).toEqual(['failed'])
    expect(runFilter(runsUrl.read('?status=bogus,failed')).status).toEqual([
      'failed',
    ])
    expect(runFilter(runsUrl.read('?status=')).status).toEqual([])
  })

  it('writes the query of a link to a filtered list', () => {
    expect(
      runsQuery({
        ...defaultFilter(),
        distributionId: 'museums.pois',
        status: [],
        hideDismissed: false,
      }),
    ).toEqual({ status: '', dismissed: 'all', distribution: 'museums.pois' })
  })
})
