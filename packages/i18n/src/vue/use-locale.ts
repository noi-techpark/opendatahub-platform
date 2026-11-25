import { onScopeDispose, readonly, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Locale, MessageKey } from '../core/index.ts'
import { useLocaleController } from './plugin.ts'

/** The current locale, the ones to choose from, and `set`, which persists the choice. */
export function useLocale() {
  const controller = useLocaleController()
  const current = shallowRef<Locale>(controller.get())
  const stop = controller.subscribe((locale) => {
    current.value = locale
  })
  onScopeDispose(stop)
  return {
    current: readonly(current),
    available: controller.available,
    set: (locale: Locale) => controller.set(locale),
  }
}

type Named = Record<string, unknown> | unknown[]

/** `t` that only accepts keys of the messages; use it in place of `useI18n().t`. */
export function useMessages() {
  const { t, te } = useI18n()
  return {
    /** Whether a message exists, for text that falls back to a default when it has no translation. */
    has: (key: string): boolean => te(key),
    t: (key: MessageKey, values?: Named): string =>
      values ? t(key, values as Record<string, unknown>) : t(key),
  }
}
