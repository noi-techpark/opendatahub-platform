import { describe, expect, it } from 'vitest'
import { carolAccess } from '../../test/support.ts'
import { hasRole, rolesOf } from './roles.ts'

describe('roles per API client', () => {
  it('looks a role up in one API only', () => {
    expect(hasRole(carolAccess, 'opendatahub-catalog', 'pipeline-author')).toBe(
      true,
    )
    expect(hasRole(carolAccess, 'opendatahub-catalog', 'catalog-editor')).toBe(
      false,
    )
    expect(hasRole(carolAccess, 'other-api', 'pipeline-author')).toBe(false)
    expect(hasRole(null, 'opendatahub-catalog', 'pipeline-author')).toBe(false)
    expect(hasRole(undefined, 'opendatahub-catalog', 'x')).toBe(false)
  })

  it('lists the roles of one API', () => {
    expect(rolesOf(carolAccess, 'opendatahub-catalog')).toEqual([
      'pipeline-author',
    ])
    expect(rolesOf(carolAccess, 'other-api')).toEqual([])
  })
})
