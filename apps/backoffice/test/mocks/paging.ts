import { HttpResponse } from 'msw'

const maxPageSize = 200

/** The 400 the API answers for `limit`, `cursor` or an out-of-range `pagenumber` or `pagesize`. */
export function pagingProblem(url: URL) {
  const params = url.searchParams
  const legacy = ['limit', 'cursor'].find((name) => params.has(name))
  const number = Number(params.get('pagenumber') ?? 1)
  const size = Number(params.get('pagesize') ?? 50)
  const invalid =
    legacy ??
    (!Number.isInteger(number) || number < 1 ? 'pagenumber' : undefined) ??
    (!Number.isInteger(size) || size < 1 || size > maxPageSize
      ? 'pagesize'
      : undefined)
  if (!invalid) return undefined
  return HttpResponse.json(
    {
      type: 'https://opendatahub.com/problems/bad-request',
      title: 'Bad Request',
      status: 400,
      detail: legacy
        ? `${legacy} is not a parameter; page with pagenumber and pagesize`
        : `${invalid} is out of range`,
    },
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

/** One page of a list as the API answers it: the items and the paging fields. */
export function numbered<T>(items: T[], url: URL) {
  const pagenumber = Number(url.searchParams.get('pagenumber') ?? 1)
  const pagesize = Number(url.searchParams.get('pagesize') ?? 50)
  const start = (pagenumber - 1) * pagesize
  return {
    items: items.slice(start, start + pagesize),
    total: items.length,
    totalPages: Math.ceil(items.length / pagesize),
    pagenumber,
    pagesize,
  }
}

/** The answer of a numbered list, or the 400 of a request that paged the old way. */
export function numberedResponse<T>(items: T[], url: URL) {
  return pagingProblem(url) ?? HttpResponse.json(numbered(items, url))
}
