import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { describe, expect, it } from 'vitest'
import { useLiveStatus } from './live-status.ts'

function inComponent() {
  let chip!: ReturnType<typeof useLiveStatus>
  mount(
    defineComponent({
      setup() {
        chip = useLiveStatus([
          { state: 'ok', count: 2, updatedAt: 1000 },
          { state: 'error', count: 0, updatedAt: undefined },
        ])
        return () => null
      },
    }),
  )
  return chip
}

describe('useLiveStatus', () => {
  it('summarises the lines it is given and opens and closes the list', () => {
    const chip = inComponent()
    expect(chip.summary.value).toMatchObject({ state: 'warning', vehicles: 2 })
    expect(chip.open.value).toBe(false)
    chip.toggle()
    expect(chip.open.value).toBe(true)
    chip.close()
    expect(chip.open.value).toBe(false)
    expect(chip.panelId).toMatch(/\S/)
  })
})
