import { describe, expect, it } from 'vitest'
import { allows, catalogRoles } from './roles.ts'

describe('allows', () => {
  it('lets a higher engine role do what a lower one may', () => {
    expect(allows(['pipeline-author'], 'pipeline-viewer')).toBe(true)
    expect(allows(['pipeline-operator'], 'pipeline-viewer')).toBe(true)
    expect(allows(['pipeline-viewer'], 'pipeline-operator')).toBe(false)
    expect(allows(['pipeline-operator'], 'pipeline-author')).toBe(false)
  })

  it('keeps the catalog editor apart from the engine ladder', () => {
    expect(allows(['pipeline-author'], 'catalog-editor')).toBe(false)
    expect(allows(['catalog-editor'], 'pipeline-viewer')).toBe(false)
    expect(allows(['catalog-editor'], 'catalog-editor')).toBe(true)
  })

  it('allows nothing without a role', () => {
    expect(allows([], 'pipeline-viewer')).toBe(false)
  })
})

describe('catalogRoles', () => {
  it('reads the roles of the catalog client only, ignoring unknown ones', () => {
    const access = [
      {
        clientId: 'opendatahub-catalog',
        label: 'Catalog',
        roles: [
          { name: 'catalog-editor', inherited: false },
          { name: 'pipeline-operator', inherited: false },
          { name: 'something-else', inherited: false },
        ],
      },
      {
        clientId: 'odh-iam',
        label: 'IAM',
        roles: [{ name: 'pipeline-author', inherited: false }],
      },
    ]
    expect(catalogRoles(access)).toEqual([
      'pipeline-operator',
      'catalog-editor',
    ])
  })

  it('is empty before the access is known', () => {
    expect(catalogRoles(null)).toEqual([])
  })
})
