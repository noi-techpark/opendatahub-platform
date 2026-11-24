import {
  ConfigError,
  parseConfig,
  type RawConfig,
} from '../runtime/schema/index.ts'
import { envNames, rawConfigFromEnv, type Env } from './env.ts'

// `<` is escaped so a value can never close the script element that loads the file; the two line
// separators are valid in JSON but ended a string literal in JavaScript before ES2019.
function literal(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll(' ', '\\u2028')
    .replaceAll(' ', '\\u2029')
}

export function renderConfigJs(raw: RawConfig): string {
  return `window.__OPENDATAHUB_CONFIG__ = ${literal(raw)};\n`
}

/** The file an app image writes at start; refuses to start on an invalid environment. */
export function renderConfigFromEnv(env: Env): string {
  const raw = rawConfigFromEnv(env)
  try {
    parseConfig(raw)
  } catch (error) {
    if (error instanceof ConfigError) {
      throw new Error(
        error.format((key) => envNames[key as keyof typeof envNames] ?? key),
      )
    }
    throw error
  }
  return renderConfigJs(raw)
}
