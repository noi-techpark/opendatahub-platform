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
