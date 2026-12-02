import { cspInclude, widgetHostInclude, widgetHostServer } from './csp.ts'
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
export const mapUrlsName = 'OPENDATAHUB_MAP_URLS'
export const connectUrlsName = 'OPENDATAHUB_CONNECT_URLS'
export const imgUrlsName = 'OPENDATAHUB_IMG_URLS'
export const styleNonceName = 'OPENDATAHUB_STYLE_NONCE'

function list(value: string | undefined) {
  return (value ?? '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean)
}

/** What the app's image says about itself, beside the environment. */
export interface ImageFacts {
  /**
   * The element tags of the trusted store widgets the app's registration lists. A pin of
   * `OPENDATAHUB_TRUSTED_STORE_WIDGETS` for any other tag refuses the start: its files would be
   * allowed by the policy and run by nothing.
   */
  trustedStoreTags?: readonly string[]
}

function unlistedPins(config: AppConfig, image: ImageFacts): string[] {
  const listed = new Set(image.trustedStoreTags ?? [])
  return Object.keys(config.trustedStoreWidgets ?? {}).filter(
    (tag) => !listed.has(tag),
  )
}

function parseEnv(
  env: Env,
  image: ImageFacts = {},
): { raw: RawConfig; config: AppConfig } {
  const raw = rawConfigFromEnv(env)
  let config: AppConfig
  try {
    config = parseConfig(raw)
  } catch (error) {
    if (error instanceof ConfigError) {
      throw new Error(
        error.format((key) => envNames[key as keyof typeof envNames] ?? key),
      )
    }
    throw error
  }
  const unlisted = unlistedPins(config, image)
  if (unlisted.length > 0) {
    throw new Error(
      `${envNames.trustedStoreWidgets}: ${unlisted.join(', ')} is not a trusted store widget of this app.`,
    )
  }
  return { raw, config }
}

/** The file an app image writes at start; refuses to start on an invalid environment. */
export function renderConfigFromEnv(env: Env, image: ImageFacts = {}): string {
  return renderConfigJs(parseEnv(env, image).raw)
}

/**
 * The nginx include with the Content-Security-Policy of an app image. Optional, comma-separated
 * lists widen it for apps that need more than the APIs: the origin of `OPENDATAHUB_MAP_STYLE_URL`
 * is always allowed for a map, `OPENDATAHUB_MAP_URLS` names further map servers (tiles, glyphs and
 * sprites on other hosts), `OPENDATAHUB_CONNECT_URLS` other origins it fetches from, such as the
 * live feeds of the catalog, and `OPENDATAHUB_IMG_URLS` hosts it loads images from, such as tool icons.
 * `OPENDATAHUB_STYLE_NONCE=true` lets styles injected at run time carry a per-response nonce.
 */
export function renderCspFromEnv(env: Env, image: ImageFacts = {}): string {
  return cspInclude(parseEnv(env, image).config, {
    mapUrls: list(env[mapUrlsName]),
    connectUrls: list(env[connectUrlsName]),
    imgUrls: list(env[imgUrlsName]),
    styleNonce: env[styleNonceName] === 'true',
  })
}

/**
 * The `robots.txt` of an app image. `OPENDATAHUB_INDEXABLE=false` keeps an app out of the index
 * even in production; any other value, or none, leaves the environment's setting in force.
 */
export function renderRobotsFromEnv(env: Env, image: ImageFacts = {}): string {
  const { config } = parseEnv(env, image)
  return robotsTxt(config, { indexable: env[indexableName] !== 'false' })
}

/**
 * The nginx include of the console's widget host (`/widget-host/`): its page and policy while
 * `OPENDATAHUB_STORE_WIDGETS=on` and `OPENDATAHUB_STORE_WIDGET_HOST` is on the console's origin, a
 * 404 otherwise and in every other app.
 */
export function renderWidgetHostFromEnv(
  env: Env,
  image: ImageFacts = {},
): string {
  return widgetHostInclude(parseEnv(env, image).config)
}

/**
 * The nginx server of the widget host when `OPENDATAHUB_STORE_WIDGET_HOST` names a host of its own:
 * the same page there and nothing else; empty otherwise.
 */
export function renderWidgetHostServerFromEnv(
  env: Env,
  image: ImageFacts = {},
): string {
  return widgetHostServer(parseEnv(env, image).config)
}
