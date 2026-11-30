// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

const allowed = new Set(['http:', 'https:', 'mailto:'])

/** The address a link widget opens, or null for anything that is not a web or mail address: a stored value is untrusted, and a `javascript:` address must never reach a button. */
export function linkUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const address = value.trim()
  try {
    return allowed.has(new URL(address).protocol) ? address : null
  } catch {
    return null
  }
}

/** Where a link leads, short enough to show beside its title: the host of a web address, the address of a mail. Null where `linkUrl` refuses the value. */
export function linkHost(value: unknown): string | null {
  const address = linkUrl(value)
  if (address === null) return null
  const url = new URL(address)
  return url.protocol === 'mailto:'
    ? decodeURIComponent(url.pathname)
    : url.host
}
