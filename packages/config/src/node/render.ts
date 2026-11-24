import { cspInclude } from './csp.ts'
import { robotsTxt } from '../runtime/indexing.ts'
import {
  ConfigError,
  parseConfig,
  type AppConfig,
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

export const indexableName = 'OPENDATAHUB_INDEXABLE'

function parseEnv(env: Env): { raw: RawConfig; config: AppConfig } {
  const raw = rawConfigFromEnv(env)
  try {
    return { raw, config: parseConfig(raw) }
  } catch (error) {
    if (error instanceof ConfigError) {
      throw new Error(
        error.format((key) => envNames[key as keyof typeof envNames] ?? key),
      )
    }
    throw error
  }
}

/** The file an app image writes at start; refuses to start on an invalid environment. */
export function renderConfigFromEnv(env: Env): string {
  return renderConfigJs(parseEnv(env).raw)
}

/** The nginx include with the Content-Security-Policy of an app image. */
export function renderCspFromEnv(env: Env): string {
  return cspInclude(parseEnv(env).config)
}

/**
 * The `robots.txt` of an app image. `OPENDATAHUB_INDEXABLE=false` keeps an app out of the index
 * even in production; any other value, or none, leaves the environment's setting in force.
 */
export function renderRobotsFromEnv(env: Env): string {
  const { config } = parseEnv(env)
  return robotsTxt(config, { indexable: env[indexableName] !== 'false' })
}
