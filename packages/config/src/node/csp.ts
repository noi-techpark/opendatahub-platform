import type { AppConfig } from '../runtime/schema/index.ts'
import { hasComponentOrigins } from '../runtime/store-frame.ts'

// What a validated origin looks like: scheme, host and an optional port. Anything else could end
// the quoted header value or a directive of the policy, so it stops the container instead.
const origin = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/

function originOf(url: string): string {
  const parsed = new URL(url)
  if (parsed.username || parsed.password) {
    throw new Error(
      `Cannot put ${JSON.stringify(url)} into a Content-Security-Policy: it carries credentials.`,
    )
  }
  const value = parsed.origin
  if (!origin.test(value)) {
    throw new Error(
      `Cannot put ${JSON.stringify(value)} into a Content-Security-Policy.`,
    )
  }
  return value
}

// A script is named by its whole address: a source with a path matches that file and no other, so
// the store's other files, and other widgets in it, stay refused. Characters that could end the
// value, a directive or the policy are refused.
const filePath = /^(\/[A-Za-z0-9._~%@:+-]+)+$/

function fileSource(url: string): string {
  const parsed = new URL(url)
  const origin = originOf(url)
  if (parsed.search || parsed.hash || !filePath.test(parsed.pathname)) {
    throw new Error(
      `Cannot put ${JSON.stringify(url)} into a Content-Security-Policy: it is not the address of one file.`,
    )
  }
  return `${origin}${parsed.pathname}`
}

// `https://*.opendatahub.com/a.js` names that file on every subdomain; the wildcard is taken out for
// the parsing and put back, like `originOrWildcard`.
function fileSourceOrWildcard(url: string): string {
  originOrWildcard(url)
  if (!url.includes('://*.')) return fileSource(url)
  return fileSource(url.replace('*.', '')).replace('://', '://*.')
}

// `https://*.opendatahub.com` names every subdomain; the wildcard is taken out for the parsing and
// put back, so what is left is validated like any origin.
function originOrWildcard(url: string): string {
  const wildcard = /^(https?:\/\/)\*\./.exec(url)
  if (!wildcard) return originOf(url)
  const origin = originOf(url.replace('*.', ''))
  // `*.com` would name every site under a public suffix; a wildcard needs a domain of its own.
  const host = new URL(origin).hostname
  if (host.split('.').length < 2) {
    throw new Error(
      `Cannot put ${JSON.stringify(url)} into a Content-Security-Policy: a wildcard needs a domain, such as *.example.com.`,
    )
  }
  return origin.replace('://', '://*.')
}

export interface CspOptions {
  /** Origins the page may also fetch from, such as `https://*.opendatahub.com` for live feeds. */
  connectUrls?: string[]
  /** URLs of the map style and tile servers an app with a map reads from, such as `https://tiles.example`. */
  mapUrls?: string[]
  /** Origins the page may load images from, such as `https://*.opendatahub.com` for tool icons. */
  imgUrls?: string[]
  /**
   * Allows `<style>` elements that carry the nonce of the response, which nginx also writes into
   * `<meta name="csp-nonce">`. For a library that injects its styles at run time, such as CodeMirror.
   */
  styleNonce?: boolean
}

/**
 * The Content-Security-Policy of an app: its own files only, and the APIs, Keycloak and IAM it
 * talks to, the timeseries API among them where the environment names one. The values come from
 * the validated config, so one image serves every environment.
 * An app with a map also names its map servers (the origin of `mapStyleUrl` and any in
 * `mapUrls`), for data and images, and may start map workers from blobs. `imgUrls` and
 * `connectUrls` add hosts for images and fetches. The files of the trusted store widgets
 * (`trustedStoreWidgets`) are scripts by their whole address, never their store's origin. Every list is validated the same way: an
 * origin, or a wildcard under a domain of its own. The page may frame Keycloak and itself, for the
 * hidden frame of the single sign-on check, and nothing may frame the page.
 */
type PolicyConfig = Pick<
  AppConfig,
  | 'catalogApiUrl'
  | 'iamUrl'
  | 'keycloak'
  | 'mapStyleUrl'
  | 'timeseriesApiUrl'
  | 'trustedStoreWidgets'
  | 'storeWidgets'
>

/**
 * What the console's own page adds for store widgets (docs/adr/0001): their API to read a
 * version from and the host page to frame. Only `dom` isolation lets their scripts into the page.
 */
function storeSources(config: PolicyConfig) {
  const store = config.storeWidgets
  if (!store) return { script: [], connect: [], frame: [] }
  return {
    script: store.isolation === 'dom' ? store.origins.map(originOf) : [],
    connect: [originOf(store.apiUrl)],
    frame: [originOrWildcard(store.hostUrl)],
  }
}

export function contentSecurityPolicy(
  config: PolicyConfig,
  options: CspOptions = {},
): string {
  const mapUrls = [
    ...(config.mapStyleUrl ? [config.mapStyleUrl] : []),
    ...(options.mapUrls ?? []),
  ]
  const mapOrigins = [...new Set(mapUrls.map(originOrWildcard))]
  const connectOrigins = (options.connectUrls ?? []).map(originOrWildcard)
  const imgOrigins = [...new Set((options.imgUrls ?? []).map(originOrWildcard))]
  const keycloak = originOf(config.keycloak.url)
  const store = storeSources(config)
  const connect = [
    ...new Set([
      "'self'",
      originOf(config.iamUrl),
      keycloak,
      originOf(config.catalogApiUrl),
      ...(config.timeseriesApiUrl ? [originOf(config.timeseriesApiUrl)] : []),
      ...mapOrigins,
      ...connectOrigins,
      ...store.connect,
    ]),
  ]
  const map = mapOrigins.length > 0
  const img = [
    "'self'",
    'data:',
    ...(map ? ['blob:'] : []),
    ...new Set([...mapOrigins, ...imgOrigins]),
  ]
  const scripts = [
    "'self'",
    ...Object.values(config.trustedStoreWidgets ?? {}).flatMap((pin) =>
      pin.scripts.map((script) => fileSource(script.url)),
    ),
    ...store.script,
  ]
  const frames = [...new Set(["'self'", keycloak, ...store.frame])]
  return [
    "default-src 'self'",
    `script-src ${scripts.join(' ')}`,
    `style-src 'self'${options.styleNonce ? " 'nonce-$request_id'" : ''}`,
    `connect-src ${connect.join(' ')}`,
    `img-src ${img.join(' ')}`,
    ...(map ? ["worker-src 'self' blob:"] : []),
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self' ${keycloak}`,
    `frame-src ${frames.join(' ')}`,
    "frame-ancestors 'none'",
  ].join('; ')
}

/** An nginx include that adds the policy to every response of the location that includes it. */
export function cspInclude(
  config: PolicyConfig,
  options: CspOptions = {},
): string {
  const header = `add_header Content-Security-Policy "${contentSecurityPolicy(config, options)}" always;\n`
  if (!options.styleNonce) return header
  return `${header}sub_filter '<head>' '<head><meta name="csp-nonce" content="$request_id">';\nsub_filter_once on;\n`
}

type WidgetHostConfig = Pick<AppConfig, 'appUrls' | 'storeWidgets'>

/**
 * The policy of the page that runs one store widget in a sandboxed frame (docs/adr/0001). It
 * repeats the sandbox, so the page is sandboxed even when opened on its own; it runs its
 * own script, `/widget-host/host.js`, and the store's, which the page narrows further to the
 * confirmed hashes before it loads any; only the console may frame it. The network is open to any
 * https host, for data, styles, fonts, images, media and websockets: what a widget calls cannot be
 * known in advance, and the frame holds no credential to protect. Origins served over plain http,
 * the store and the host page locally, stay named. Widgets style themselves at run time, which is
 * why inline styles are allowed here and nowhere else. Scripts stay the confirmed files: no
 * `'unsafe-eval'`, no inline handlers, and no frames inside the frame.
 */
export function widgetHostPolicy(config: WidgetHostConfig): string | undefined {
  const store = config.storeWidgets
  if (!store) return undefined
  const host = originOrWildcard(store.hostUrl)
  const hostScript = fileSourceOrWildcard(`${store.hostUrl}/host.js`)
  const origins = store.origins.map(originOf)
  const plainHttp = (origin: string) => !origin.startsWith('https:')
  const httpStores = origins.filter(plainHttp)
  const network = ['https:', ...httpStores]
  const styles = [...new Set([host, ...origins])].filter(plainHttp)
  return [
    "default-src 'none'",
    `script-src ${[hostScript, ...origins].join(' ')}`,
    `style-src ${["'unsafe-inline'", 'https:', ...styles].join(' ')}`,
    `connect-src ${['https:', 'wss:', ...httpStores].join(' ')}`,
    `img-src data: blob: ${network.join(' ')}`,
    `font-src data: ${network.join(' ')}`,
    `media-src data: blob: ${network.join(' ')}`,
    'worker-src blob:',
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors ${originOf(config.appUrls.console)}`,
    sandboxOf(store.hostUrl),
  ].join('; ')
}

/**
 * The page keeps its origin only where that origin is one component's own: on a shared host,
 * same origin would let the widgets on it share storage and script each other's frames.
 */
function sandboxOf(hostUrl: string): string {
  return hasComponentOrigins(hostUrl)
    ? 'sandbox allow-scripts allow-same-origin'
    : 'sandbox allow-scripts'
}

// The host page with its own policy, as nginx directives of the location `/widget-host/`. Its files
// are read by a page of opaque origin on a shared host, hence the open CORS header on them, which
// carry nothing private. A missing file is a 404, never the page. The referrer policy is the
// browser's default, not no-referrer: OpenStreetMap's tile servers refuse a browser request without
// a Referer, and a request to another origin carries only the host page's origin.
function widgetHostPage(policy: string): string[] {
  return [
    `add_header Content-Security-Policy "${policy}" always;`,
    'add_header X-Content-Type-Options "nosniff" always;',
    'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
    'add_header Access-Control-Allow-Origin "*" always;',
    'add_header Cache-Control "no-cache" always;',
    'index index.html;',
    'try_files $uri $uri/ =404;',
  ]
}

const notFound = [
  'add_header X-Content-Type-Options "nosniff" always;',
  'return 404;',
]

/**
 * The host names the widget host has to itself, or undefined while it shares the console's origin.
 * With an origin per component they are the wildcard and its base, so the base name is answered by
 * the host page's server too, never by the console.
 */
function ownHostNames(config: WidgetHostConfig): string[] | undefined {
  const store = config.storeWidgets
  if (!store) return undefined
  const host = originOrWildcard(store.hostUrl)
  if (host === originOf(config.appUrls.console)) return undefined
  const name = new URL(host.replace('*.', '')).hostname
  return hasComponentOrigins(store.hostUrl) ? [name, `*.${name}`] : [name]
}

/**
 * The nginx include of the console's `/widget-host/`: the host page while store widgets are on and
 * it shares the console's origin, a 404 otherwise, so the console's host name never serves it
 * when it has a host name of its own.
 */
export function widgetHostInclude(config: WidgetHostConfig): string {
  const policy = widgetHostPolicy(config)
  const lines =
    policy && !ownHostNames(config) ? widgetHostPage(policy) : notFound
  return `${lines.join('\n')}\n`
}

/**
 * The nginx server of the widget host on a host name of its own (docs/adr/0001): the host page
 * under `/widget-host/` and a 404 for everything else. Empty while store widgets are off or the
 * host shares the console's origin. It listens on the port of the image's nginx.conf, whose
 * default server stays the console.
 */
export function widgetHostServer(config: WidgetHostConfig): string {
  const policy = widgetHostPolicy(config)
  const hostNames = ownHostNames(config)
  if (!policy || !hostNames) return ''
  const indent = (lines: string[]) => lines.map((line) => `    ${line}`)
  return [
    'server {',
    '  listen 8080;',
    `  server_name ${hostNames.join(' ')};`,
    '  location ^~ /widget-host/ {',
    ...indent(widgetHostPage(policy)),
    '  }',
    '  location / {',
    ...indent(notFound),
    '  }',
    '}',
    '',
  ].join('\n')
}
