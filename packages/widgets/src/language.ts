// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

export const languages = ['en', 'it', 'de'] as const

export type Language = (typeof languages)[number]

/** The language an element shows: its `lang` attribute when supported, otherwise English. */
export function resolveLanguage(value: string | null | undefined): Language {
  const tag = (value ?? '').trim().toLowerCase().split('-')[0]
  return (languages as readonly string[]).includes(tag ?? '')
    ? (tag as Language)
    : 'en'
}

export type Strings<K extends string> = Record<Language, Record<K, string>>

/** Looks a text up in the language's table, English when the language lacks it; `{name}` placeholders are filled from `values`. */
export function translator<K extends string>(
  strings: Strings<K>,
  language: Language,
) {
  return (key: K, values: Record<string, string | number> = {}): string => {
    const text = strings[language]?.[key] ?? strings.en[key] ?? key
    return text.replace(/\{(\w+)\}/g, (_, name: string) =>
      String(values[name] ?? ''),
    )
  }
}
