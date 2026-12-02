import { join } from 'node:path'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const app = join(import.meta.dirname, '..')

async function guarded(file: string) {
  const config = await new ESLint({ cwd: app }).calculateConfigForFile(file)
  const severity = config.rules?.['vue/no-restricted-static-attribute']
  return (Array.isArray(severity) ? severity[0] : severity) === 2
}

describe('the new-tab guard', () => {
  it('holds the store links to the same tab', async () => {
    expect(await guarded('src/components/dashboard/EditToolbar.vue')).toBe(true)
    expect(await guarded('src/components/dashboard/StoreBrowseCard.vue')).toBe(
      true,
    )
  })

  it('still allows the confirmed link out of a store widget frame', async () => {
    expect(await guarded('src/components/dashboard/StoreWidgetFrame.vue')).toBe(
      false,
    )
  })
})
