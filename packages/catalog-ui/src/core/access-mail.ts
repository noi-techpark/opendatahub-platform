import {
  messageTemplate,
  type Locale,
  type MessageKey,
} from '@opendatahub/i18n'
import type { AccessPlan } from './providers.ts'

/** What a request for access names: the collection, and the dataset when the request is for one. */
export interface AccessMailContext {
  lang: Locale
  /** The Open Data Hub help address, where a request goes when the provider gave no address of its own. */
  helpEmail: string
  collection: { id: string; title: string }
  dataset?: { id: string; title: string }
  /** Where the data is on discovery, so the reader of the email can open it. */
  pageUrl: string
}

/** One email to write: the closed providers that decide, the address, and the prefilled `mailto:` link. */
export interface AccessMail {
  providers: string[]
  to: string
  href: string
}

type MailText =
  | 'subject'
  | 'greeting'
  | 'intro'
  | 'collection'
  | 'dataset'
  | 'datasets'
  | 'page'
  | 'decidedBy'
  | 'about'
  | 'who'
  | 'use'
  | 'account'
  | 'closing'

const CRLF = '\r\n'

/**
 * The emails that ask for access to what the plan covers, one per address: a provider whose request link
 * is a `mailto:` is written to there, every other closed provider, with or without a web link, through the
 * help address. Providers that share an address share its email.
 */
export function accessMailsOf(
  plan: AccessPlan,
  context: AccessMailContext,
): AccessMail[] {
  const own = new Map<string, string>()
  for (const target of plan.targets) {
    if (target.kind !== 'email') continue
    for (const name of target.providers) own.set(name, target.target)
  }
  const byAddress = new Map<string, string[]>()
  for (const name of plan.providers) {
    const address = own.get(name) ?? context.helpEmail
    const key = address.toLowerCase()
    byAddress.set(key, [...(byAddress.get(key) ?? []), name])
  }
  return [...byAddress.values()].map((providers) => {
    const to = own.get(providers[0]!) ?? context.helpEmail
    return { providers, to, href: mailtoLink(to, providers, context) }
  })
}

function mailtoLink(
  to: string,
  providers: string[],
  context: AccessMailContext,
) {
  const text = (key: MailText, values: Record<string, string> = {}) =>
    fill(
      messageTemplate(
        context.lang,
        `discovery.request.mail.${key}` as MessageKey,
      ),
      values,
    )
  const { collection, dataset } = context
  const subject = text('subject', { title: (dataset ?? collection).title })
  const body = [
    text('greeting'),
    '',
    text('intro'),
    '',
    text('collection', collection),
    dataset ? text('dataset', dataset) : text('datasets'),
    text('page', { url: context.pageUrl }),
    text('decidedBy', {
      providers: new Intl.ListFormat(context.lang, {
        type: 'conjunction',
      }).format(providers),
    }),
    '',
    text('about'),
    text('who'),
    text('use'),
    text('account'),
    '',
    text('closing'),
  ].join(CRLF)
  const address = encodeURIComponent(to).replaceAll('%40', '@')
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '')
}
