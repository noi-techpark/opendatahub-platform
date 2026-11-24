import { defaultLocale, matchLocale, type Locale } from './locales.ts'

export interface NegotiationInput {
  /** What the person chose in the app. */
  chosen?: Locale | null
  /** `navigator.languages`, most preferred first. */
  languages?: readonly string[]
}

/** The person's choice first, then the browser's languages in order, then English. */
export function negotiateLocale(input: NegotiationInput): Locale {
  if (input.chosen) return input.chosen
  for (const tag of input.languages ?? []) {
    const match = matchLocale(tag)
    if (match) return match
  }
  return defaultLocale
}
