import type { Detail, Language, LocalizedLabel } from '../api/types.ts'

export interface LocalizedText {
  title: string
  description: string
  lang: Language
}

// English is always present (the contract requires it), so it is the fallback for any language.
export function localized(detail: Detail, lang: Language): LocalizedText {
  const chosen = detail[lang]
  if (chosen) {
    return {
      title: chosen.title,
      description: chosen.description ?? '',
      lang,
    }
  }
  return {
    title: detail.en.title,
    description: detail.en.description ?? '',
    lang: 'en',
  }
}

export function labelIn(label: LocalizedLabel | undefined, lang: Language) {
  if (!label) return undefined
  return label[lang] ?? label.en
}

export function langOf(label: LocalizedLabel, lang: Language): Language {
  return label[lang] ? lang : 'en'
}

export const languageNames: Record<Language, string> = {
  en: 'English',
  it: 'Italiano',
  de: 'Deutsch',
}
