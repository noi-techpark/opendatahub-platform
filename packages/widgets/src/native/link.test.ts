// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { linkHost, linkUrl } from './link.ts'

describe('linkUrl', () => {
  it.each([
    [
      'https://databrowser.opendatahub.com/dataset/table/tourism/Accommodation',
      'https://databrowser.opendatahub.com/dataset/table/tourism/Accommodation',
    ],
    ['  http://localhost:8080/x  ', 'http://localhost:8080/x'],
    [
      'mailto:help@opendatahub.com?subject=Hello',
      'mailto:help@opendatahub.com?subject=Hello',
    ],
  ])('keeps %s', (input, expected) => {
    expect(linkUrl(input)).toBe(expected)
  })

  it.each([
    '',
    'example.com',
    '/profile',
    'javascript:alert(1)',
    'data:text/html,x',
    'ftp://example.com',
    'tel:+39',
    42,
    undefined,
    null,
  ])('refuses %s', (input) => {
    expect(linkUrl(input)).toBeNull()
  })
})

describe('linkHost', () => {
  it.each([
    [
      'https://databrowser.opendatahub.com/dataset/table/tourism',
      'databrowser.opendatahub.com',
    ],
    [
      'http://databrowser.localhost:8800/dataset/table',
      'databrowser.localhost:8800',
    ],
    ['mailto:help@opendatahub.com?subject=Hello', 'help@opendatahub.com'],
  ])('names where %s leads', (input, expected) => {
    expect(linkHost(input)).toBe(expected)
  })

  it.each(['', 'javascript:alert(1)', 'not an address', undefined])(
    'names nothing for %s',
    (input) => {
      expect(linkHost(input)).toBeNull()
    },
  )
})
