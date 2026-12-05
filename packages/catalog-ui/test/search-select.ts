import { flushPromises, type DOMWrapper } from '@vue/test-utils'

// What the helpers use of a field, so a found and a gotten one both do.
type Field = Pick<DOMWrapper<Element>, 'element' | 'setValue'>

// The searchable Select of the design system: its list is drawn in the page body, apart from the
// field, and updates after the primitive's own timers.
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 5))
  await flushPromises()
}

/** Types into a searchable select so its list opens on the matches. */
export async function typeInto(input: Field, text: string) {
  await settle()
  ;(input.element as HTMLInputElement).focus()
  await input.setValue(text)
  await settle()
}

/** The rows of the open list, each its label and description. */
export function listedRows(): string[] {
  return [...document.body.querySelectorAll('[role="option"]')].map(
    (row) => row.textContent?.trim() ?? '',
  )
}

/** Leaves the field with a press outside: the list closes, and an emptied field clears the select. */
export async function leave(input: Field) {
  document.body.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }),
  )
  ;(input.element as HTMLInputElement).blur()
  await settle()
}

async function choose(row: HTMLElement) {
  for (const type of ['pointerdown', 'pointerup'])
    row.dispatchEvent(new PointerEvent(type, { bubbles: true }))
  row.click()
  await settle()
}

/** Picks the row of the open list with this value, or the row that keeps the typed text. */
export async function pickRow(value: string | { custom: true }) {
  const row = document.body.querySelector<HTMLElement>(
    typeof value === 'string'
      ? `[role="option"][data-value=${JSON.stringify(value)}]`
      : '[role="option"][data-custom]',
  )
  if (!row) throw new Error(`No row ${JSON.stringify(value)} in the list`)
  await choose(row)
}

/**
 * Types a text and keeps it, as a person does who enters a value: the row that keeps the typed
 * text where the select allows that, else the option whose label the text is.
 */
export async function enterText(input: Field, text: string) {
  await typeInto(input, text)
  if (!text.trim()) {
    await leave(input)
    return
  }
  const rows = [
    ...document.body.querySelectorAll<HTMLElement>('[role="option"]'),
  ]
  const same = (row: HTMLElement) =>
    row.querySelector('span')?.textContent?.trim().toLowerCase() ===
    text.trim().toLowerCase()
  const row =
    rows.find((item) => item.hasAttribute('data-custom')) ?? rows.find(same)
  if (!row) throw new Error(`Nothing in the list keeps ${JSON.stringify(text)}`)
  await choose(row)
}
