import {
  createTourRunner,
  installTourRouter,
  type TourDefinition,
  type TourKeys,
  type TourRunner,
  type TourText,
} from 'opendatahub-vue-design'
import type { AppConfig } from '@opendatahub/config'
import {
  defaultLocale,
  isLocale,
  locales,
  messageTemplate,
  messages,
  type LocaleController,
  type MessageKey,
  type MessageSchema,
} from '@opendatahub/i18n'
import { inject, shallowRef, type InjectionKey, type Plugin } from 'vue'
import type { Router } from 'vue-router'

/** The apps a tour runs in, by their key in the runner's origins. */
export type TourApp = 'discovery' | 'console' | 'databrowser'

/** The address keys of every tour, the same in each app so a handoff carries them across. */
export const tourKeys: TourKeys = {
  tour: 'tour',
  step: 'step',
  language: 'tl',
  handoff: 'th',
}

/** Where the "What's new" entry starts a tour: a step of this app, or of another one it links to. */
export interface TourEntry {
  tour: string
  app: TourApp
  step: string
  /** The step's address in its app: path and query, without the tour keys. */
  url: string
}

export interface AppTourOptions {
  app: Exclude<TourApp, 'databrowser'>
  config: Pick<AppConfig, 'tours' | 'appUrls' | 'databrowserUrl'>
  router: Router
  locale: LocaleController
  tours: readonly TourDefinition[]
  entry: TourEntry
}

/** What the shell's tour layer, entry and prompt read; absent while the environment has no tours. */
export interface AppTour {
  runner: TourRunner
  entry: TourEntry
  /**
   * Starts the entry's tour in this app at the entry's address, carrying over only the tour keys: a
   * search or filters left in the address could otherwise hide the targets of the first steps. A tour
   * resumed from the address or from storage never passes here, so it keeps the person's address.
   */
  start(): Promise<void>
  /** The entry's address with the tour keys when it starts in another app; undefined when it starts here. */
  entryHref(): string | undefined
}

const appTourKey: InjectionKey<AppTour | undefined> = Symbol('opendatahub-tour')

function originsOf(config: AppTourOptions['config']): Record<string, string> {
  return {
    discovery: config.appUrls.discovery,
    console: config.appUrls.console,
    ...(config.databrowserUrl ? { databrowser: config.databrowserUrl } : {}),
  }
}

function createAppTour(options: AppTourOptions): AppTour {
  const origins = originsOf(options.config)
  const language = shallowRef(options.locale.get())
  options.locale.subscribe((locale) => {
    language.value = locale
  })
  const runner = createTourRunner({
    app: options.app,
    origins,
    keys: tourKeys,
    languages: locales,
    language: () => language.value,
    storageKey: 'opendatahub-tour',
    tours: options.tours,
    appsWithoutLanguage: ['databrowser'],
    navigate: (href) => void options.router.push(href),
    replace: (href) => void options.router.replace(href),
    hiddenOn: (url) => url.pathname === '/auth/callback',
  })
  installTourRouter(options.router, runner)
  const { entry } = options
  const entryHref = () =>
    entry.app === options.app
      ? undefined
      : runner.href(new URL(entry.url, origins[entry.app]).href, {
          tour: entry.tour,
          step: entry.step,
          app: entry.app,
        })
  async function start() {
    const here = new URL(
      options.router.currentRoute.value.fullPath,
      window.location.origin,
    )
    const address = new URL(entry.url, here.origin)
    for (const key of Object.values(tourKeys)) {
      const value = here.searchParams.get(key)
      if (value !== null) address.searchParams.set(key, value)
    }
    await options.router.push(
      `${address.pathname}${address.search}${address.hash}`,
    )
    runner.start(entry.tour, entry.step)
  }
  return { runner, entry, entryHref, start }
}

/**
 * Runs the app's tours when the environment switches them on (`OPENDATAHUB_TOURS`): the runner on
 * the app's router and language, read by the shell's layer, "What's new" entry and prompt.
 */
export function appTourPlugin(options: AppTourOptions): Plugin {
  return {
    install(app) {
      app.provide(
        appTourKey,
        options.config.tours ? createAppTour(options) : undefined,
      )
    },
  }
}

export function useAppTour(): AppTour | undefined {
  return inject(appTourKey, undefined)
}

type StepId = keyof MessageSchema['tour']['steps']
type OpenerId = keyof MessageSchema['tour']['openers']

const text =
  (key: MessageKey): TourText =>
  (language) =>
    messageTemplate(isLocale(language) ? language : defaultLocale, key)

interface StepTexts {
  title: TourText
  body: TourText
  action?: TourText
  nextHint?: TourText
}

/**
 * The texts of a step, in the tour's language, from `tour.json`: title and body, and the `action` of an
 * action step or the `nextHint` of an info step where the file has one.
 */
export function tourStepTexts(id: StepId): StepTexts {
  const declared: Record<string, string> = messages.en.tour.steps[id]
  const optional = (field: 'action' | 'nextHint') =>
    field in declared
      ? { [field]: text(`tour.steps.${id}.${field}` as MessageKey) }
      : {}
  return {
    title: text(`tour.steps.${id}.title`),
    body: text(`tour.steps.${id}.body`),
    ...optional('action'),
    ...optional('nextHint'),
  }
}

type ExploreId = keyof MessageSchema['tour']['explore']['steps']

/** An explore stop: its title and the shared "take a look around" body, shown as the runner's pill. */
export function tourExploreStep(id: ExploreId): {
  id: ExploreId
  explore: true
  title: TourText
  body: TourText
} {
  return {
    id,
    explore: true,
    title: text(`tour.explore.steps.${id}`),
    body: text('tour.explore.body'),
  }
}

type AltStepId = keyof MessageSchema['tour']['alternatives']

/** The title and body a step shows as a card when its target is not on the page. */
export function tourAltTexts(id: AltStepId): {
  altTitle: TourText
  altBody: TourText
} {
  return {
    altTitle: text(`tour.alternatives.${id}.title`),
    altBody: text(`tour.alternatives.${id}.body`),
  }
}

/** The body a step shows while it points at the opener of its target (a phone drawer, a menu). */
export function tourOpenerText(id: OpenerId): TourText {
  return text(`tour.openers.${id}`)
}
