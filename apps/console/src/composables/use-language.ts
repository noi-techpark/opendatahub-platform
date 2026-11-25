import { isLocale, languageNames, type Locale } from '@opendatahub/i18n'
import { useLocale, useLocaleController } from '@opendatahub/i18n/vue'
import { useMe } from '@opendatahub/identity/vue'
import { computed, ref } from 'vue'

/**
 * The language setting of the settings page. It writes through the locale controller, whose
 * `onChange` the shell connects to `PUT /v1/me/preferences`: there is no second write path.
 */
export function useLanguage() {
  const controller = useLocaleController()
  const locale = useLocale()
  const me = useMe()
  const touched = ref(false)

  return {
    current: locale.current,
    options: computed(() =>
      locale.available.map((value) => ({
        value,
        label: languageNames[value],
      })),
    ),
    currentName: computed(() => languageNames[locale.current.value]),
    /** IAM holds no language for the person yet, and nothing was chosen on this page. */
    unsaved: computed(
      () => me.ready.value && !me.data.value?.locale && !touched.value,
    ),
    choose(value: string | undefined): void {
      if (!isLocale(value)) return
      touched.value = true
      locale.set(value as Locale)
    },
    /** Saves the language shown, which a first visit never chose. */
    saveCurrent(): void {
      touched.value = true
      controller.persist()
    },
  }
}
