import { inject, type InjectionKey, type Plugin } from 'vue'
import { createI18n } from 'vue-i18n'
import {
  createLocale,
  defaultLocale,
  messages,
  type LocaleController,
  type LocaleOptions,
} from '../core/index.ts'

const controllerKey: InjectionKey<LocaleController> =
  Symbol('opendatahub-locale')

/**
 * `app.use(createI18nPlugin())` installs vue-i18n in Composition API mode with the shared
 * messages and English as fallback, and keeps it in step with the controller's locale. Pass a controller
 * to share one with code outside Vue.
 */
export function createI18nPlugin(
  options: LocaleOptions | LocaleController = {},
): Plugin {
  const controller = isController(options) ? options : createLocale(options)
  return {
    install(app) {
      const i18n = createI18n({
        legacy: false,
        locale: controller.get(),
        fallbackLocale: defaultLocale,
        messages,
      })
      controller.subscribe((locale) => {
        i18n.global.locale.value = locale
      })
      app.use(i18n)
      app.provide(controllerKey, controller)
    },
  }
}

function isController(
  options: LocaleOptions | LocaleController,
): options is LocaleController {
  return 'subscribe' in options
}

export function useLocaleController(): LocaleController {
  const controller = inject(controllerKey, null)
  if (!controller) {
    throw new Error('No locale: install it with app.use(createI18nPlugin()).')
  }
  return controller
}
