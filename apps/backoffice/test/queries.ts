import type { VueWrapper } from '@vue/test-utils'

function visibleText(text: string) {
  return text.replace(/\s*·\s*optional$/, '').trim()
}

/** The control a `<label>` of exactly this text points at; the "optional" marker is not part of it. */
export function field(wrapper: VueWrapper, label: string) {
  const found = wrapper
    .findAll('label')
    .find((item) => visibleText(item.text()) === label)
  if (!found) throw new Error(`No field ${label}`)
  return wrapper.find(`#${CSS.escape(found.attributes('for')!)}`)
}

export function button(wrapper: VueWrapper, text: string) {
  const found = wrapper
    .findAll('button')
    .find((item) => item.text().includes(text))
  if (!found) throw new Error(`No button ${text}`)
  return found
}

/** The checkbox inside a group (a fieldset) whose legend starts with `group`. */
export function option(wrapper: VueWrapper, group: string, label: string) {
  const set = wrapper
    .findAll('fieldset')
    .find((item) => item.find('legend').text().startsWith(group))
  if (!set) throw new Error(`No group ${group}`)
  const found = set
    .findAll('label')
    .find((item) => item.text().trim() === label)
  if (!found) throw new Error(`No option ${label}`)
  return found.find('input[type="checkbox"]')
}

/** The pager above or below a list. */
export function pager(
  wrapper: VueWrapper,
  position: 'above' | 'below' = 'below',
) {
  const found = wrapper
    .findAll('nav')
    .find((item) =>
      item.attributes('aria-label')?.endsWith(`${position} the list`),
    )
  if (!found) throw new Error(`No pager ${position} the list`)
  return found
}

/** A button of a pager by its accessible name, such as "Next page" or "Page 3". */
export function pagerButton(
  wrapper: VueWrapper,
  name: string,
  position: 'above' | 'below' = 'below',
) {
  const found = pager(wrapper, position)
    .findAll('button')
    .find((item) => item.attributes('aria-label') === name)
  if (!found) throw new Error(`No pager button ${name}`)
  return found
}

/** What a pager says of the range on screen, such as "1–50 of 80". */
export function pagerSummary(
  wrapper: VueWrapper,
  position: 'above' | 'below' = 'below',
) {
  return pager(wrapper, position).find('p').text()
}
