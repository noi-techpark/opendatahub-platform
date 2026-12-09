import enAuth from '../../messages/en/auth.json'
import enBackoffice from '../../messages/en/backoffice.json'
import enBackofficeCatalog from '../../messages/en/backoffice-catalog.json'
import enBackofficeChangelog from '../../messages/en/backoffice-changelog.json'
import enBackofficePipelines from '../../messages/en/backoffice-pipelines.json'
import enBackofficePipelinesRuns from '../../messages/en/backoffice-pipelines-runs.json'
import enBackofficePipelinesFlows from '../../messages/en/backoffice-pipelines-flows.json'
import enBackofficePipelinesForms from '../../messages/en/backoffice-pipelines-forms.json'
import enBackofficePipelinesEditor from '../../messages/en/backoffice-pipelines-editor.json'
import enBackofficePipelinesScripts from '../../messages/en/backoffice-pipelines-scripts.json'
import enBackofficePipelinesQueues from '../../messages/en/backoffice-pipelines-queues.json'
import enChangelog from '../../messages/en/changelog.json'
import enCommon from '../../messages/en/common.json'
import enConsole from '../../messages/en/console.json'
import enDashboard from '../../messages/en/dashboard.json'
import enDiscovery from '../../messages/en/discovery.json'
import enLogin from '../../messages/en/login.json'
import enMapElement from '../../messages/en/map-element.json'
import enShell from '../../messages/en/shell.json'
import enTour from '../../messages/en/tour.json'
import deAuth from '../../messages/de/auth.json'
import deBackoffice from '../../messages/de/backoffice.json'
import deBackofficeCatalog from '../../messages/de/backoffice-catalog.json'
import deBackofficeChangelog from '../../messages/de/backoffice-changelog.json'
import deBackofficePipelines from '../../messages/de/backoffice-pipelines.json'
import deBackofficePipelinesRuns from '../../messages/de/backoffice-pipelines-runs.json'
import deBackofficePipelinesFlows from '../../messages/de/backoffice-pipelines-flows.json'
import deBackofficePipelinesForms from '../../messages/de/backoffice-pipelines-forms.json'
import deBackofficePipelinesEditor from '../../messages/de/backoffice-pipelines-editor.json'
import deBackofficePipelinesScripts from '../../messages/de/backoffice-pipelines-scripts.json'
import deBackofficePipelinesQueues from '../../messages/de/backoffice-pipelines-queues.json'
import deChangelog from '../../messages/de/changelog.json'
import deCommon from '../../messages/de/common.json'
import deConsole from '../../messages/de/console.json'
import deDashboard from '../../messages/de/dashboard.json'
import deDiscovery from '../../messages/de/discovery.json'
import deLogin from '../../messages/de/login.json'
import deMapElement from '../../messages/de/map-element.json'
import deShell from '../../messages/de/shell.json'
import deTour from '../../messages/de/tour.json'
import itAuth from '../../messages/it/auth.json'
import itBackoffice from '../../messages/it/backoffice.json'
import itBackofficeCatalog from '../../messages/it/backoffice-catalog.json'
import itBackofficeChangelog from '../../messages/it/backoffice-changelog.json'
import itBackofficePipelines from '../../messages/it/backoffice-pipelines.json'
import itBackofficePipelinesRuns from '../../messages/it/backoffice-pipelines-runs.json'
import itBackofficePipelinesFlows from '../../messages/it/backoffice-pipelines-flows.json'
import itBackofficePipelinesForms from '../../messages/it/backoffice-pipelines-forms.json'
import itBackofficePipelinesEditor from '../../messages/it/backoffice-pipelines-editor.json'
import itBackofficePipelinesScripts from '../../messages/it/backoffice-pipelines-scripts.json'
import itBackofficePipelinesQueues from '../../messages/it/backoffice-pipelines-queues.json'
import itChangelog from '../../messages/it/changelog.json'
import itCommon from '../../messages/it/common.json'
import itConsole from '../../messages/it/console.json'
import itDashboard from '../../messages/it/dashboard.json'
import itDiscovery from '../../messages/it/discovery.json'
import itLogin from '../../messages/it/login.json'
import itMapElement from '../../messages/it/map-element.json'
import itShell from '../../messages/it/shell.json'
import itTour from '../../messages/it/tour.json'
import type { Locale } from './locales.ts'

const en = {
  changelog: enChangelog,
  common: enCommon,
  console: enConsole,
  dashboard: enDashboard,
  discovery: enDiscovery,
  mapElement: enMapElement,
  backoffice: {
    ...enBackoffice,
    catalog: enBackofficeCatalog,
    changelog: enBackofficeChangelog,
    pipelines: {
      ...enBackofficePipelines,
      ...enBackofficePipelinesRuns,
      ...enBackofficePipelinesFlows,
      ...enBackofficePipelinesForms,
      ...enBackofficePipelinesEditor,
      ...enBackofficePipelinesScripts,
      ...enBackofficePipelinesQueues,
    },
  },
  auth: enAuth,
  shell: enShell,
  login: enLogin,
  tour: enTour,
}

/** The English messages are the schema every other locale must match. */
export type MessageSchema = typeof en

type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}`
}[keyof T & string]

/** `common.signIn`, `auth.callback.working`, ... every key of the English messages. */
export type MessageKey = Paths<MessageSchema>

export const messages: Record<Locale, MessageSchema> = {
  en,
  it: {
    changelog: itChangelog,
    common: itCommon,
    console: itConsole,
    dashboard: itDashboard,
    discovery: itDiscovery,
    mapElement: itMapElement,
    backoffice: {
      ...itBackoffice,
      catalog: itBackofficeCatalog,
      changelog: itBackofficeChangelog,
      pipelines: {
        ...itBackofficePipelines,
        ...itBackofficePipelinesRuns,
        ...itBackofficePipelinesFlows,
        ...itBackofficePipelinesForms,
        ...itBackofficePipelinesEditor,
        ...itBackofficePipelinesScripts,
        ...itBackofficePipelinesQueues,
      },
    },
    auth: itAuth,
    shell: itShell,
    login: itLogin,
    tour: itTour,
  },
  de: {
    changelog: deChangelog,
    common: deCommon,
    console: deConsole,
    dashboard: deDashboard,
    discovery: deDiscovery,
    mapElement: deMapElement,
    backoffice: {
      ...deBackoffice,
      catalog: deBackofficeCatalog,
      changelog: deBackofficeChangelog,
      pipelines: {
        ...deBackofficePipelines,
        ...deBackofficePipelinesRuns,
        ...deBackofficePipelinesFlows,
        ...deBackofficePipelinesForms,
        ...deBackofficePipelinesEditor,
        ...deBackofficePipelinesScripts,
        ...deBackofficePipelinesQueues,
      },
    },
    auth: deAuth,
    shell: deShell,
    login: deLogin,
    tour: deTour,
  },
}

/**
 * The `discovery` area alone, for a bundle that needs nothing else (the search element on the
 * website): importing `messages` would carry every area of every locale.
 */
export const discoveryMessages: Record<Locale, MessageSchema['discovery']> = {
  en: en.discovery,
  it: messages.it.discovery,
  de: messages.de.discovery,
}

/** The `mapElement` area alone, for the map element's bundle: it loads in other people's pages and carries no other area. */
export const mapElementMessages: Record<Locale, MessageSchema['mapElement']> = {
  en: enMapElement,
  it: itMapElement,
  de: deMapElement,
}

/**
 * The `changelog` area alone, for the changelog element's bundle and the shared changelog components,
 * which read it by language without vue-i18n.
 */
export const changelogMessages: Record<Locale, MessageSchema['changelog']> = {
  en: enChangelog,
  it: itChangelog,
  de: deChangelog,
}

/**
 * The texts of a searchable select's list (no matches, keep the typed text, more matches, clear), by
 * language and with their `{name}` placeholders as written, for components that read them without
 * vue-i18n, such as the shared changelog picker. It reads only the `common` files, so a bundle that
 * imports it does not carry every area.
 */
export const selectMessages: Record<Locale, MessageSchema['common']['select']> =
  {
    en: enCommon.select,
    it: itCommon.select,
    de: deCommon.select,
  }
