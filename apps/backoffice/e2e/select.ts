import { expect, type Locator } from '@playwright/test'

/**
 * The design system's Select is a native `<select>` on a touch screen and a listbox with a mouse,
 * which is how these specs run; the helpers drive either.
 */
const isNative = (select: Locator) =>
  select.evaluate((element) => element.tagName === 'SELECT')

/** Chooses an option by its value, or by its label when given as `{ label }`. */
export async function pick(
  select: Locator,
  option: string | { label: string },
): Promise<void> {
  if (await isNative(select)) {
    await select.selectOption(option)
    return
  }
  await select.click()
  const page = select.page()
  const entry =
    typeof option === 'string'
      ? page.locator(`[role="option"][data-value=${JSON.stringify(option)}]`)
      : page.getByRole('option', { name: option.label, exact: true })
  await entry.click()
}

/** The labels of every option, in order. */
export async function optionLabels(select: Locator): Promise<string[]> {
  if (await isNative(select)) return select.locator('option').allTextContents()
  await select.click()
  const labels = await select.page().getByRole('option').allTextContents()
  await select.page().keyboard.press('Escape')
  return labels
}

/** The value of the chosen option, or an empty string while none is. */
export async function picked(select: Locator): Promise<string> {
  if (await isNative(select)) return select.inputValue()
  return (await select.getAttribute('data-value')) ?? ''
}

export async function expectPicked(
  select: Locator,
  value: string,
): Promise<void> {
  await expect(select).toBeVisible()
  if (await isNative(select)) await expect(select).toHaveValue(value)
  else await expect(select).toHaveAttribute('data-value', value)
}

/**
 * Types into a searchable select and leaves it with Tab, which keeps the text: the option it is the
 * label of, or the text itself where the select allows any.
 */
export async function enterText(combobox: Locator, text: string) {
  await combobox.fill(text)
  await combobox.press('Tab')
}
