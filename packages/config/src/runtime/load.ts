import { parseConfig, type AppConfig } from './schema/index.ts'

declare global {
  interface Window {
    __OPENDATAHUB_CONFIG__?: unknown
  }
}

export interface ConfigSource {
  __OPENDATAHUB_CONFIG__?: unknown
}

export function loadConfig(source: ConfigSource = window): AppConfig {
  return parseConfig(source.__OPENDATAHUB_CONFIG__)
}

let loaded: AppConfig | undefined

/** Reads `/config.js` once; call it at startup so a bad file fails before anything renders. */
export function getConfig(): AppConfig {
  loaded ??= loadConfig()
  return loaded
}
