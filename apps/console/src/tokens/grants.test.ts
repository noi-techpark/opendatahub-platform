import { describe, expect, it } from 'vitest'
import { catalogAccess, token } from '../../test/support.ts'
import {
  accessLines,
  buildGrants,
  emptySelections,
  expiryState,
  inheritedRoles,
  selectableRoles,
} from './grants.ts'

describe('roles of an API', () => {
  it('offers the roles that are not inherited and names the inherited ones apart', () => {
    expect(selectableRoles(catalogAccess)).toEqual(['catalog-editor'])
    expect(inheritedRoles(catalogAccess)).toEqual(['catalog-basic'])
  })

  it('offers nothing on an API the person holds no role on', () => {
    expect(selectableRoles(undefined)).toEqual([])
    expect(inheritedRoles(undefined)).toEqual([])
  })
})

describe('buildGrants', () => {
  it('asks for every role, present and future, with the wildcard', () => {
    expect(
      buildGrants({ catalog: { mode: 'all', roles: ['ignored'] } }),
    ).toEqual({ catalog: ['*'] })
  })

  it('asks for the roles picked', () => {
    expect(
      buildGrants({ catalog: { mode: 'some', roles: ['a', 'b'] } }),
    ).toEqual({ catalog: ['a', 'b'] })
  })

  it('leaves out an API with no access and one with nothing picked', () => {
    expect(
      buildGrants({
        none: { mode: 'none', roles: ['a'] },
        empty: { mode: 'some', roles: [] },
      }),
    ).toEqual({})
  })
})

describe('emptySelections', () => {
  it('finds the APIs set to chosen roles with none chosen', () => {
    expect(
      emptySelections({
        a: { mode: 'some', roles: [] },
        b: { mode: 'some', roles: ['x'] },
        c: { mode: 'none', roles: [] },
        d: { mode: 'all', roles: [] },
      }),
    ).toEqual(['a'])
  })
})

describe('accessLines', () => {
  const apis = [
    { clientId: 'opendatahub-catalog', label: 'Catalog' },
    { clientId: 'odh-api-core', label: 'Content API' },
  ]

  it('lists what the token carries now, by API', () => {
    expect(accessLines(token(), apis)).toEqual([
      {
        clientId: 'opendatahub-catalog',
        label: 'Catalog',
        roles: ['catalog-editor', 'catalog-basic'],
        followsAll: false,
      },
    ])
  })

  it('says when the token follows every role of its owner', () => {
    const [line] = accessLines(
      token({ grants: { 'opendatahub-catalog': ['*'] } }),
      apis,
    )
    expect(line?.followsAll).toBe(true)
  })

  it('has no line for a token that carries nothing', () => {
    expect(accessLines(token({ grants: {}, effective: {} }), apis)).toEqual([])
  })
})

describe('expiryState', () => {
  const now = new Date('2026-11-24T12:00:00Z')

  it.each([
    [{ expiresAt: null, expired: false }, 'never'],
    [{ expiresAt: '2026-11-01T00:00:00Z', expired: true }, 'expired'],
    [{ expiresAt: '2026-12-01T00:00:00Z', expired: false }, 'soon'],
    [{ expiresAt: '2027-03-01T00:00:00Z', expired: false }, 'later'],
  ] as const)('reads %j as %s', (input, expected) => {
    expect(expiryState(input, now)).toBe(expected)
  })
})
