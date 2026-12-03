import { describe, expect, it } from 'vitest'
import { accessMailsOf, type AccessMailContext } from './access-mail.ts'
import { accessPlanOf } from './providers.ts'

const context: AccessMailContext = {
  lang: 'en',
  helpEmail: 'help@example.org',
  dataset: { id: 'toll', title: 'Toll stations' },
  distribution: { id: 'toll.traffic', title: 'Traffic on the A22' },
  pageUrl: 'https://discovery.example/distributions/toll.traffic',
}

const closed = (name: string | undefined, accessRequest?: string) => ({
  provider: name === undefined ? undefined : { name },
  closed: true,
  accessRequest,
})

const plan = (...providers: ReturnType<typeof closed>[]) =>
  accessPlanOf([{ providers }])

function parts(href: string) {
  const [head, query] = href.split('?') as [string, string]
  const params = new URLSearchParams(query)
  return {
    head,
    subject: params.get('subject')!,
    body: params.get('body')!,
  }
}

describe('accessMailsOf', () => {
  it('writes to the address of a mailto request link, in the provider’s own name', () => {
    const [mail, ...rest] = accessMailsOf(
      plan(closed('IDM', 'mailto:ask@example.org?subject=x')),
      context,
    )
    expect(rest).toEqual([])
    expect(mail!.to).toBe('ask@example.org')
    expect(mail!.providers).toEqual(['IDM'])
    expect(parts(mail!.href).head).toBe('mailto:ask@example.org')
  })

  it('writes to the help address for a web link and for a provider without a link', () => {
    const mails = accessMailsOf(
      plan(
        closed('A22', 'https://forms.example/ask'),
        closed('LTS'),
        closed('IDM', 'mailto:ask@example.org'),
      ),
      context,
    )
    expect(mails.map((mail) => [mail.to, mail.providers])).toEqual([
      ['help@example.org', ['A22', 'LTS']],
      ['ask@example.org', ['IDM']],
    ])
    expect(parts(mails[0]!.href).head).toBe('mailto:help@example.org')
  })

  it('shares one email between providers that share an address', () => {
    const mails = accessMailsOf(
      plan(
        closed('A', 'mailto:Ask@example.org'),
        closed('B', 'mailto:ask@example.org'),
      ),
      context,
    )
    expect(mails).toHaveLength(1)
    expect(mails[0]!.providers).toEqual(['A', 'B'])
  })

  it('asks for closed data that names no provider under "Provider not named", at its own address', () => {
    const mails = accessMailsOf(
      plan(closed(undefined, 'mailto:ask@example.org'), closed('A22')),
      context,
    )
    expect(mails.map((mail) => [mail.to, mail.providers])).toEqual([
      ['help@example.org', ['A22']],
      ['ask@example.org', ['Provider not named']],
    ])
  })

  it('has nothing to write when no provider is closed', () => {
    expect(accessMailsOf(plan(), context)).toEqual([])
  })

  it('names the data, the page, the deciders and the prompts, with CRLF line breaks', () => {
    const [mail] = accessMailsOf(plan(closed('A22'), closed('IDM')), context)
    const { subject, body } = parts(mail!.href)
    expect(subject).toBe('Access request: Traffic on the A22')
    expect(body.split('\r\n')).toEqual([
      'Hello,',
      '',
      'I would like to ask for access to the following data on Open Data Hub.',
      '',
      'Dataset: Toll stations (toll)',
      'Distribution: Traffic on the A22 (toll.traffic)',
      'Page: https://discovery.example/distributions/toll.traffic',
      'Decided by: A22 and IDM',
      '',
      'To decide, you need to know:',
      'Who I am and my organisation: ',
      'What I will use the data for: ',
      'The email of my Open Data Hub account: ',
      '',
      'Thank you, and kind regards',
    ])
    expect(body).not.toMatch(/(^|[^\r])\n/)
  })

  it('asks for the dataset as a whole when no distribution is named', () => {
    const [mail] = accessMailsOf(plan(closed('A22')), {
      ...context,
      distribution: undefined,
      pageUrl: 'https://discovery.example/datasets/toll',
    })
    const { subject, body } = parts(mail!.href)
    expect(subject).toBe('Access request: Toll stations')
    expect(body).toContain('Distributions: every one of this dataset')
    expect(body).not.toContain('Distribution: ')
  })

  it.each([
    ['it', 'Richiesta di accesso: Traffic on the A22', 'Buongiorno,'],
    ['de', 'Zugangsanfrage: Traffic on the A22', 'Guten Tag,'],
  ] as const)('is written in %s', (lang, subject, greeting) => {
    const [mail] = accessMailsOf(plan(closed('A22')), { ...context, lang })
    const parsed = parts(mail!.href)
    expect(parsed.subject).toBe(subject)
    expect(parsed.body.startsWith(`${greeting}\r\n`)).toBe(true)
    expect(parsed.body).toContain('Open Data Hub')
  })

  it('encodes what the catalog supplies so it cannot add a header or a recipient', () => {
    const [mail] = accessMailsOf(
      plan(closed('A', 'mailto:a@b.c?bcc=evil@x.y')),
      {
        ...context,
        dataset: { id: 'toll', title: 'T&body=x\r\nBcc: evil@x.y' },
        distribution: undefined,
      },
    )
    const { head, subject } = parts(mail!.href)
    expect(head).toBe('mailto:a@b.c')
    expect(subject).toBe('Access request: T&body=x\r\nBcc: evil@x.y')
    expect(mail!.href).not.toMatch(/[\r\n ]/)
    expect(new URLSearchParams(mail!.href.split('?')[1]).getAll('bcc')).toEqual(
      [],
    )
  })

  it('keeps the address of a decoded mailto link from adding a query', () => {
    const [mail] = accessMailsOf(
      plan(closed('A', 'mailto:a%40b.c%3Fcc%3Dx@y.z')),
      context,
    )
    expect(mail!.href.split('?')).toHaveLength(2)
    expect(mail!.href.startsWith('mailto:a@b.c%3Fcc%3Dx@y.z?')).toBe(true)
  })

  it('stays short enough for a mail program', () => {
    const [mail] = accessMailsOf(plan(closed('A22')), context)
    expect(mail!.href.length).toBeLessThan(1000)
  })
})
