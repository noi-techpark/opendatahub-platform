import type { AppConfig } from '@opendatahub/config'
import { inject, type App, type InjectionKey } from 'vue'

const key: InjectionKey<AppConfig> = Symbol('app-config')

export function configPlugin(config: AppConfig) {
  return {
    install(app: App) {
      app.provide(key, config)
    },
  }
}

/** The runtime configuration the app was started with, handed in once by `main.ts`. */
export function useAppConfig(): AppConfig {
  const config = inject(key)
  if (!config) throw new Error('The app config is not installed.')
  return config
}
