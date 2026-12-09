export const environments = ['local', 'test', 'prod'] as const

export type Environment = (typeof environments)[number]

export type Badge = 'LOCAL' | 'TEST'

export type Robots = 'noindex' | 'index'

export interface RawConfig {
  environment?: unknown
  catalogApiUrl?: unknown
  iamUrl?: unknown
  keycloak?: { url?: unknown; realm?: unknown; clientId?: unknown }
  appUrls?: {
    discovery?: unknown
    console?: unknown
    backoffice?: unknown
    website?: unknown
  }
  docsUrl?: unknown
  helpEmail?: unknown
  ssoTimeoutMs?: unknown
  cookieDomain?: unknown
  mapStyleUrl?: unknown
  databrowserUrl?: unknown
  analyticsUrl?: unknown
  timeseriesApiUrl?: unknown
  tours?: unknown
  trustedStoreWidgets?: unknown
  trustedStoreCdnUrl?: unknown
  traceUrlTemplate?: unknown
  storeWidgets?: unknown
  storeWidgetOrigins?: unknown
  storeApiUrl?: unknown
  storeWidgetHost?: unknown
  storeWidgetIsolation?: unknown
  storeUrl?: unknown
  storeWidgetsBlocked?: unknown
}

/**
 * Widgets of the webcomponent store on the console dashboard, a switch that is off unless an
 * operator turns it on (docs/adr/0001). Present only when on.
 */
export interface StoreWidgets {
  /** Origins a store widget's script may come from; also its host page's `script-src`. */
  origins: string[]
  /** The store's API, which names a version's file, hash, tag and options. */
  apiUrl: string
  /**
   * The page that runs a store widget in a sandboxed frame: `<scheme>://*.<host>/widget-host`, an
   * origin per component (`storeFrameUrl`), or `<origin>/widget-host`, one shared by all, in the
   * local environment only.
   */
  hostUrl: string
  /** The store's site, which "Browse widgets" opens. */
  storeUrl: string
  /** `frame`: a sandboxed iframe. `dom`: the console's own page, in the local environment only. */
  isolation: 'frame' | 'dom'
  /** Components or versions the operator blocked: never read from the store, run or added. */
  blocked: BlockedStoreWidget[]
}

/** A store component, or one version of it when `version` is set, that this console refuses. */
export interface BlockedStoreWidget {
  /** The component's uuid in this environment's store, lower case. */
  id: string
  version?: string
  /** What the console shows in the widget's place. */
  reason?: string
}

/** One version of a store component, as the store's descriptor names it. */
export interface TrustedStorePin {
  /** The component's uuid in this environment's store. */
  id: string
  /** The store's version tag. */
  version: string
  /** Every file of the version, in the descriptor's order, each with its `sha384-…`. */
  scripts: { url: string; integrity: string }[]
}

export interface AppConfig {
  environment: Environment
  /** What the shell shows next to the logo; null in production. */
  badge: Badge | null
  /** `noindex` outside production; whether a production app is indexed is the app's call. */
  robots: Robots
  /** Origin of the catalog API (metadata-api and the engine, which lives under `/orchestrator/`). */
  catalogApiUrl: string
  iamUrl: string
  keycloak: {
    url: string
    realm: string
    clientId: string
    issuer: string
  }
  appUrls: {
    discovery: string
    console: string
    backoffice: string
    /** The Open Data Hub website of the same environment, which the header's About links to. */
    website: string
  }
  /** The documentation the apps link to; defaults to https://docs.opendatahub.com. */
  docsUrl: string
  /** Where "Send a request" writes to, as a mailto link; defaults to help@opendatahub.com. */
  helpEmail: string
  /**
   * Milliseconds each wait of the single sign-on check takes at most: Keycloak's answer in the
   * hidden frame, the exchange of its code and, after a sign-in, IAM's answer about the person.
   * Defaults to 4000.
   */
  ssoTimeoutMs: number
  /**
   * The domain the two hint cookies are shared on, for the apps of one environment to read them:
   * `opendatahub.com`. Every app URL must be on it. Absent, the cookies are host-only, which is all
   * a `*.localhost` host can have, because browsers refuse a cookie for the domain `localhost`.
   */
  cookieDomain?: string
  /** Style JSON of the base map in apps that show one; absent means the design system's default. */
  mapStyleUrl?: string
  /** Origin of the Databrowser the console's table links and pins point at; absent where there is none. */
  databrowserUrl?: string
  /** Origin of the Analytics tool whose pins the console accepts; absent where there is none. */
  analyticsUrl?: string
  /** Origin of the timeseries API the console's chart reads; absent, the chart is not offered. */
  timeseriesApiUrl?: string
  /**
   * The apps offer their guided tours, which hand over to the Databrowser and so need
   * `databrowserUrl`. Present only while an environment switches them on.
   */
  tours?: true
  /**
   * Where this environment's webcomponent store keeps the reviewed version of each trusted store
   * widget, by element tag (docs/adr/0001). The console's registration decides which widgets are
   * trusted; a registered one without a version here is not offered, and a dashboard that holds
   * one says so.
   */
  trustedStoreWidgets?: Record<string, TrustedStorePin>
  /**
   * Where the backoffice sends a person to look at a run's trace: an https URL with `{traceId}`
   * and, optionally, `{spanId}`. Absent when the environment has no trace viewer.
   */
  traceUrlTemplate?: string
  /** Absent while store widgets are off, which is the default. */
  storeWidgets?: StoreWidgets
}
