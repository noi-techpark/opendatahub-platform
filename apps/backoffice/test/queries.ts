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
