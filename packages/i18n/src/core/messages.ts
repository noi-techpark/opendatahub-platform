import enAuth from '../../messages/en/auth.json'
import enCommon from '../../messages/en/common.json'
import enConsole from '../../messages/en/console.json'
import enDiscovery from '../../messages/en/discovery.json'
import enLogin from '../../messages/en/login.json'
import enShell from '../../messages/en/shell.json'
import deAuth from '../../messages/de/auth.json'
import deCommon from '../../messages/de/common.json'
import deConsole from '../../messages/de/console.json'
import deDiscovery from '../../messages/de/discovery.json'
import deLogin from '../../messages/de/login.json'
import deShell from '../../messages/de/shell.json'
import itAuth from '../../messages/it/auth.json'
import itCommon from '../../messages/it/common.json'
import itConsole from '../../messages/it/console.json'
import itDiscovery from '../../messages/it/discovery.json'
import itLogin from '../../messages/it/login.json'
import itShell from '../../messages/it/shell.json'
import type { Locale } from './locales.ts'

const en = {
  common: enCommon,
  console: enConsole,
  discovery: enDiscovery,
  auth: enAuth,
  shell: enShell,
  login: enLogin,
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
    common: itCommon,
    console: itConsole,
    discovery: itDiscovery,
    auth: itAuth,
    shell: itShell,
    login: itLogin,
  },
  de: {
    common: deCommon,
    console: deConsole,
    discovery: deDiscovery,
    auth: deAuth,
    shell: deShell,
    login: deLogin,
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
