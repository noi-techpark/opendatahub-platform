import type { IamClient } from '@opendatahub/api'
import type { AppConfig } from '@opendatahub/config'
import { inject, type InjectionKey, type Plugin } from 'vue'

export interface AppContext {
  /** Sends through the session's fetch, so every call carries the person's bearer. */
  iam: IamClient
  config: AppConfig
}

const contextKey: InjectionKey<AppContext> = Symbol('console-context')

export function appContextPlugin(context: AppContext): Plugin {
  return { install: (app) => app.provide(contextKey, context) }
}

export function useAppContext(): AppContext {
  const context = inject(contextKey, null)
  if (!context) throw new Error('No context: install appContextPlugin().')
  return context
}
