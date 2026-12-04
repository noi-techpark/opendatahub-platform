import { changelogMessages, type Locale } from '@opendatahub/i18n'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import {
  localDate,
  localDateTime,
  type Effective,
} from '../../core/changelog/index.ts'

export type ChangelogText = (typeof changelogMessages)['en']

/** `{name}` placeholders filled; one not given stays as written, so a missing value shows. */
export function fill(
  template: string,
  values: Record<string, string | number>,
) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    values[key] === undefined ? match : String(values[key]),
  )
}

/**
 * The changelog's messages in a language, read without vue-i18n: the components render alike in the
 * apps, the console widget and the changelog element, which has no i18n of its own.
 */
export function useChangelogText(lang: MaybeRefOrGetter<Locale>) {
  return computed(() => changelogMessages[toValue(lang)])
}

/** The line that says when an entry takes effect, in the reader's time zone. */
export function effectiveText(effective: Effective, lang: Locale) {
  const text = changelogMessages[lang].entry
  if (effective.kind === 'window') {
    const from = localDateTime(effective.from, lang)
    const until = localDateTime(effective.until, lang)
    return {
      text: `${from?.text ?? ''} – ${until?.text ?? ''}`,
      utc: `${from?.utc ?? ''} – ${until?.utc ?? ''}`,
    }
  }
  const at = localDate(effective.at, lang)
  const template =
    effective.kind === 'ahead' ? text.takesEffect : text.tookEffect
  return { text: fill(template, { date: at?.text ?? '' }), utc: at?.utc ?? '' }
}
