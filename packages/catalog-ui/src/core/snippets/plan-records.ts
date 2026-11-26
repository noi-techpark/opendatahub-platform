import { contentCode, contentPageSize } from './content.ts'
import type { PlanContext } from './plan-context.ts'
import { buildCode, tryRecipe } from './plan-context.ts'
import { text } from './plan-text.ts'
import type { GetDataPlan } from './plan-text.ts'
import { timeseriesCode, timeseriesPageSize } from './timeseries.ts'
import { tryItPageSize } from './try-it.ts'
import { pageSize, withParams } from './util.ts'

export function contentPlan({ d, token, links }: PlanContext): GetDataPlan {
  const size = pageSize(d, contentPageSize)
  const entity = d.standard.entity
  return {
    returns: entity
      ? text('content.returnsEntity', { pageSize: size, entity })
      : text('content.returns', { pageSize: size }),
    token,
    facts: [
      { label: 'request', value: `GET ${d.accessURL}` },
      { label: 'paging', value: text('content.paging', { pageSize: size }) },
      {
        label: 'response',
        value:
          'application/json: TotalResults, TotalPages, CurrentPage, NextPage, Items[]',
      },
    ],
    links,
    notes: [
      text('content.noteFirstPage'),
      text('content.noteFields'),
      text('content.noteAll'),
      ...(d.closed ? [text('content.noteClosed')] : []),
    ],
    recipes: [
      tryRecipe(
        { d, token },
        text('content.trySummary', { count: pageSize(d, tryItPageSize) }),
        {
          url: withParams(d.accessURL, {
            pagenumber: 1,
            pagesize: pageSize(d, tryItPageSize),
          }),
          field: 'Items',
        },
      ),
      {
        id: 'all',
        title: text('recipe.allRecords'),
        summary: text('content.allSummary'),
        code: buildCode((language) => contentCode[language](d, token)),
      },
    ],
  }
}

export function timeseriesPlan({ d, token, links }: PlanContext): GetDataPlan {
  const size = pageSize(d, timeseriesPageSize)
  const path = d.accessURL.split(/[?#]/)[0] ?? ''
  const latest = /\/latest(?:\/|$)/.test(path)
  const flat = path.includes('/flat/')
  const shellReads = /[*'"()]/.test(d.accessURL.split('#')[0] ?? '')
  return {
    returns: text(
      latest ? 'timeseries.returnsLatest' : 'timeseries.returnsStations',
      { pageSize: size },
    ),
    token,
    facts: [
      { label: 'request', value: `GET ${d.accessURL}` },
      {
        label: 'paging',
        value: text('timeseries.paging', { pageSize: size }),
      },
      {
        label: 'response',
        value: flat
          ? text('timeseries.responseFlat')
          : 'application/json: offset, limit, data[]',
      },
    ],
    links,
    notes: [
      text('timeseries.noteSelect'),
      ...(shellReads ? [text('timeseries.noteQuote')] : []),
      ...(d.closed ? [text('timeseries.noteClosed')] : []),
    ],
    recipes: [
      tryRecipe(
        { d, token },
        text('timeseries.trySummary', { count: pageSize(d, tryItPageSize) }),
        {
          url: withParams(d.accessURL, {
            limit: pageSize(d, tryItPageSize),
            offset: 0,
          }),
          field: 'data',
        },
      ),
      {
        id: 'all',
        title: text('recipe.allRows'),
        summary: text('timeseries.allSummary'),
        code: buildCode((language) => timeseriesCode[language](d, token)),
      },
    ],
  }
}
