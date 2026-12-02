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
export const storeWidgetConnectUrlsName =
  'OPENDATAHUB_STORE_WIDGET_CONNECT_URLS'
export const storeWidgetImgUrlsName = 'OPENDATAHUB_STORE_WIDGET_IMG_URLS'

function list(value: string | undefined) {
  return (value ?? '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean)
}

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

/**
 * The nginx include with the Content-Security-Policy of an app image. Optional, comma-separated
 * lists widen it for apps that need more than the APIs: the origin of `OPENDATAHUB_MAP_STYLE_URL`
 * is always allowed for a map, `OPENDATAHUB_MAP_URLS` names further map servers (tiles, glyphs and
 * sprites on other hosts), `OPENDATAHUB_CONNECT_URLS` other origins it fetches from, such as the
 * live feeds of the catalog, and `OPENDATAHUB_IMG_URLS` hosts it loads images from, such as tool icons.
 * `OPENDATAHUB_STYLE_NONCE=true` lets styles injected at run time carry a per-response nonce.
 */
export function renderCspFromEnv(env: Env): string {
  return cspInclude(parseEnv(env).config, {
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
export function renderRobotsFromEnv(env: Env): string {
  const { config } = parseEnv(env)
  return robotsTxt(config, { indexable: env[indexableName] !== 'false' })
}

function widgetHostOptions(env: Env) {
  return {
    connectUrls: list(env[storeWidgetConnectUrlsName]),
    imgUrls: list(env[storeWidgetImgUrlsName]),
  }
}

/**
 * The nginx include of the console's widget host (`/widget-host/`): its page and policy while
 * `OPENDATAHUB_STORE_WIDGETS=on` and `OPENDATAHUB_STORE_WIDGET_HOST` is on the console's origin, a
 * 404 otherwise and in every other app. Store widgets reach the store's origins and the explicit
 * origins of `OPENDATAHUB_STORE_WIDGET_CONNECT_URLS` and `OPENDATAHUB_STORE_WIDGET_IMG_URLS`, never
 * the app's own lists, whose wildcards cover IAM and the catalog.
 */
export function renderWidgetHostFromEnv(env: Env): string {
  return widgetHostInclude(parseEnv(env).config, widgetHostOptions(env))
}

/**
 * The nginx server of the widget host when `OPENDATAHUB_STORE_WIDGET_HOST` names a host of its own:
 * the same page there and nothing else; empty otherwise.
 */
export function renderWidgetHostServerFromEnv(env: Env): string {
  return widgetHostServer(parseEnv(env).config, widgetHostOptions(env))
}
