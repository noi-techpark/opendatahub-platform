// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { filterExpression, tableUrl } from './url.ts'

const base = 'https://databrowser.opendatahub.com'

describe('filterExpression', () => {
  it.each([
    [{ field: 'Active', operator: 'eq', value: 'true' }, 'eq(Active,true)'],
    [{ field: 'Type', operator: 'eq', value: 'Hotel' }, 'eq(Type,"Hotel")'],
    [{ field: 'Beds', operator: 'ge', value: '40' }, 'ge(Beds,40)'],
    [
      { field: 'Type', operator: 'in', value: 'Hotel, B&B' },
      'in(Type,"Hotel","B&B")',
    ],
    [
      { field: 'Name', operator: 'like', value: 'say "hi"' },
      'like(Name,"say \\"hi\\"")',
    ],
  ] as const)('%j', (filter, expected) => {
    expect(filterExpression({ ...filter })).toBe(expected)
  })

  it('refuses empty values and field names that could break out of the expression', () => {
    expect(
      filterExpression({ field: 'A', operator: 'eq', value: '  ' }),
    ).toBeNull()
    expect(
      filterExpression({ field: 'A,eq(B', operator: 'eq', value: '1' }),
    ).toBeNull()
    expect(
      filterExpression({ field: 'A)', operator: 'eq', value: '1' }),
    ).toBeNull()
  })
})

describe('tableUrl', () => {
  it('opens a plain table view of a Databrowser dataset', () => {
    expect(
      tableUrl(base, { label: 'x', dataset: 'tourism/Accommodation' }),
    ).toBe(`${base}/dataset/table/tourism/Accommodation`)
  })

  it('combines filters with and(), and carries columns and sort', () => {
    const url = tableUrl(base, {
      label: 'x',
      dataset: 'tourism/Accommodation',
      filters: [
        { field: 'Active', operator: 'eq', value: 'true' },
        {
          field: 'AccoTypeId',
          operator: 'in',
          value: 'HotelPension,BedBreakfast',
        },
      ],
      columns: ['Id', 'Shortname'],
      sort: '-Shortname',
    })
    expect(url).toBe(
      `${base}/dataset/table/tourism/Accommodation?rawfilter=and(eq(Active,true),in(AccoTypeId,%22HotelPension%22,%22BedBreakfast%22))&fields=Id,Shortname&rawsort=-Shortname`,
    )
  })

  it('uses the catalogue route for a distribution id', () => {
    expect(
      tableUrl(base, {
        label: 'x',
        dataset: 'parking-stations.bolzano.inventory',
      }),
    ).toBe(`${base}/catalog/distributions/parking-stations.bolzano.inventory`)
  })

  it('keeps a pasted rawFilter only when there are no structured filters', () => {
    expect(
      tableUrl(base, { label: 'x', dataset: 'a/b', rawFilter: 'eq(A,1)' }),
    ).toContain('rawfilter=eq(A,1)')
    expect(
      tableUrl(base, {
        label: 'x',
        dataset: 'a/b',
        rawFilter: 'eq(A,1)',
        filters: [{ field: 'B', operator: 'eq', value: '2' }],
      }),
    ).toContain('rawfilter=eq(B,2)')
  })

  it.each([
    '',
    'javascript:alert(1)',
    '../etc/passwd',
    'a b/c',
    'https://evil.example/x',
    'tourism//x',
  ])('rejects the dataset %j', (dataset) => {
    expect(tableUrl(base, { label: 'x', dataset })).toBeNull()
  })

  it('rejects a base that is not https', () => {
    expect(
      tableUrl('http://databrowser.example', { label: 'x', dataset: 'a/b' }),
    ).toBeNull()
    expect(
      tableUrl('javascript:alert(1)', { label: 'x', dataset: 'a/b' }),
    ).toBeNull()
    expect(
      tableUrl('http://localhost:5173', { label: 'x', dataset: 'a/b' }),
    ).toBe('http://localhost:5173/dataset/table/a/b')
    expect(
      tableUrl('http://databrowser.localhost:8800', {
        label: 'x',
        dataset: 'a/b',
      }),
    ).toBe('http://databrowser.localhost:8800/dataset/table/a/b')
    expect(
      tableUrl('http://evil.localhost.example', { label: 'x', dataset: 'a/b' }),
    ).toBeNull()
  })

  it.each([
    'ftp://a.localhost',
    'foo://a.localhost',
    'ws://localhost',
    'http://.localhost',
    'http://localhost.example',
    'http://xlocalhost',
    'http://a.localhost.',
  ])('rejects the base %s', (baseUrl) => {
    expect(tableUrl(baseUrl, { label: 'x', dataset: 'a/b' })).toBeNull()
  })

  it('accepts https on localhost and on a subdomain of it', () => {
    expect(
      tableUrl('https://localhost:5173', { label: 'x', dataset: 'a/b' }),
    ).toBe('https://localhost:5173/dataset/table/a/b')
    expect(
      tableUrl('https://databrowser.localhost', { label: 'x', dataset: 'a/b' }),
    ).toBe('https://databrowser.localhost/dataset/table/a/b')
  })
})
