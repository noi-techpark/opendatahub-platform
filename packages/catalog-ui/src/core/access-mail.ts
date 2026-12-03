import {
  messageTemplate,
  type Locale,
  type MessageKey,
} from '@opendatahub/i18n'
import { providerKey, providerName, type AccessPlan } from './providers.ts'

/** What a request for access names: the dataset, and the distribution when the request is for one. */
export interface AccessMailContext {
  lang: Locale
  /** The Open Data Hub help address, where a request goes when the provider gave no address of its own. */
  helpEmail: string
  dataset: { id: string; title: string }
  distribution?: { id: string; title: string }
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
  | 'dataset'
  | 'distribution'
  | 'distributions'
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
 * help address. Providers that share an address share its email. Closed data that names no provider is
 * asked for the same way, under the name "Provider not named".
 */
export function accessMailsOf(
  plan: AccessPlan,
  context: AccessMailContext,
): AccessMail[] {
  const unnamed = messageTemplate(context.lang, 'discovery.provider.notNamed')
  const deciders = [
    ...plan.providers.map((provider) => ({
      key: providerKey(provider),
      name: providerName(provider),
    })),
    ...(plan.unnamed ? [{ key: undefined, name: unnamed }] : []),
  ]
  const own = new Map<string | undefined, string>()
  for (const target of plan.targets) {
    if (target.kind !== 'email') continue
    for (const provider of target.providers) {
      own.set(providerKey(provider), target.target)
    }
    if (target.unnamed) own.set(undefined, target.target)
  }
  const byAddress = new Map<string, { to: string; providers: string[] }>()
  for (const decider of deciders) {
    const to = own.get(decider.key) ?? context.helpEmail
    const mail = byAddress.get(to.toLowerCase()) ?? { to, providers: [] }
    mail.providers.push(decider.name)
    byAddress.set(to.toLowerCase(), mail)
  }
  return [...byAddress.values()].map(({ to, providers }) => ({
    providers,
    to,
    href: mailtoLink(to, providers, context),
  }))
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
  const { dataset, distribution } = context
  const subject = text('subject', { title: (distribution ?? dataset).title })
  const body = [
    text('greeting'),
    '',
    text('intro'),
    '',
    text('dataset', dataset),
    distribution ? text('distribution', distribution) : text('distributions'),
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
