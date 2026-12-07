import { describe, expect, it } from 'vitest'
import { tokenPageUrl } from './get-data.ts'

describe('the token page', () => {
  it.each([
    ['https://console.example', 'https://console.example/credentials/new'],
    ['https://console.example/', 'https://console.example/credentials/new'],
    [
      'http://console.localhost:8800',
      'http://console.localhost:8800/credentials/new',
    ],
  ])('is on the console of the configuration: %s', (consoleUrl, expected) => {
    expect(tokenPageUrl(consoleUrl)).toBe(expected)
  })
})
