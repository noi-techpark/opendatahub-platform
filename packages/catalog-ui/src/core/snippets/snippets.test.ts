import { describe, expect, it } from 'vitest'
import {
  cases,
  closed,
  distribution,
  open,
  service,
} from '../../../test/snippet-cases.ts'
import {
  getDataPlan,
  snippetLanguageIds,
  tokenEnv,
  tokenMode,
  type GetDataPlan,
  type SnippetService,
} from './index.ts'

const named = (name: string) => cases.find((entry) => entry.name === name)!

function render(plan: GetDataPlan): string {
  const sections: string[] = []
  for (const recipe of plan.recipes) {
    for (const language of snippetLanguageIds) {
      const snippet = recipe.code[language]
      sections.push(
        [
          `=== ${recipe.id} / ${language} ===`,
          `save as: ${snippet.filename}`,
          snippet.install ? `install: ${snippet.install}` : undefined,
          `run: ${snippet.run}`,
          '',
          snippet.code,
          '',
        ]
          .filter((line) => line !== undefined)
          .join('\n'),
      )
    }
  }
  return sections.join('\n')
}

describe('the code of the Get data tab', () => {
  it.each(cases)('is stable for $name', async (entry) => {
    const plan = getDataPlan(entry.distribution, entry.service)
    await expect(render(plan)).toMatchFileSnapshot(`./golden/${entry.name}.txt`)
  })

  it.each(cases)(
    'has Try it first where the API pages, in every language: $name',
    ({ distribution, service }) => {
      const plan = getDataPlan(distribution, service)
      for (const recipe of plan.recipes) {
        expect(Object.keys(recipe.code).sort()).toEqual(
          [...snippetLanguageIds].sort(),
        )
      }
      const ids = plan.recipes.map((recipe) => recipe.id)
      if (
        ['opendatahub-content', 'opendatahub-timeseries'].includes(
          distribution.standard.name,
        )
      ) {
        expect(ids).toEqual(['try', 'all'])
      }
    },
  )

  it('asks the content API for a page of ten and then of a hundred', () => {
    const plan = getDataPlan(
      named('content-optional').distribution,
      named('content-optional').service,
    )
    const [tryIt, all] = plan.recipes
    expect(tryIt!.code.curl.code).toContain('pagenumber=1&pagesize=10')
    expect(tryIt!.code.curl.code).toContain('tagfilter=hotel')
    expect(tryIt!.code.curl.code).not.toContain('pagesize=3')
    expect(all!.code.python.code).toContain('pagenumber=1&pagesize=100')
  })

  it('never asks for more than the data service allows', () => {
    const plan = getDataPlan(
      named('content-closed').distribution,
      named('content-closed').service,
    )
    expect(plan.recipes[1]!.code.curl.code).toContain('pagesize=50')
    expect(plan.recipes[1]!.code.curl.code).not.toContain('pagesize=100')

    const small = getDataPlan(
      named('content-closed').distribution,
      service({ maxPageSize: 4 }),
    )
    expect(small.recipes[0]!.code.go.code).toContain('pagesize=4')
    expect(small.recipes[1]!.code.go.code).toContain('pagesize=4')
  })

  it('pages the timeseries API with limit and offset and keeps the other parameters', () => {
    const { distribution, service } = named('timeseries-optional')
    const [tryIt, all] = getDataPlan(distribution, service).recipes
    expect(tryIt!.code.curl.code).toContain(
      'where=sactive.eq.true&limit=10&offset=0',
    )
    expect(all!.code.curl.code).toContain('limit=200')
    expect(all!.code.curl.code).not.toContain('limit=5')
  })
})

describe('the token', () => {
  it.each([
    ['no data service', open, undefined, 'none'],
    ['a service without tokens', open, 'none', 'none'],
    ['a service with optional tokens', open, 'optional', 'optional'],
    ['a closed provider', closed, 'optional', 'required'],
    [
      'a closed provider and a service without tokens',
      closed,
      'none',
      'required',
    ],
    ['a closed provider and no service', closed, undefined, 'required'],
  ] as const)('is %s: %s', (_, providers, authentication, expected) => {
    const d = distribution(
      { name: 'opendatahub-content' },
      'https://content.example.test/v1/Poi',
      { providers: [...providers] },
    )
    const s = authentication ? service({ authentication }) : undefined
    expect(tokenMode(d, s)).toBe(expected)
    expect(getDataPlan(d, s).token).toBe(expected)
  })

  it.each(['content-no-token', 'content-optional', 'content-closed'])(
    'shows in the code as the mode says: %s',
    (name) => {
      const entry = cases.find((candidate) => candidate.name === name)!
      const plan = getDataPlan(entry.distribution, entry.service)
      for (const recipe of plan.recipes) {
        for (const language of snippetLanguageIds) {
          const code = recipe.code[language].code
          if (plan.token === 'none') {
            expect(code).not.toContain(tokenEnv)
            expect(code).not.toContain('Authorization')
          } else {
            expect(code).toContain(tokenEnv)
            expect(code).toContain('Authorization')
          }
          if (plan.token === 'required') expect(code).toContain('Required')
          if (plan.token === 'optional') expect(code).toContain('Optional')
        }
      }
    },
  )

  it('is never written into the code', () => {
    for (const { distribution, service } of cases) {
      const plan = getDataPlan(distribution, service)
      for (const recipe of plan.recipes) {
        for (const language of snippetLanguageIds) {
          expect(recipe.code[language].code).not.toMatch(
            /odh_pat_[A-Za-z0-9]{4}/,
          )
        }
      }
    }
  })
})

describe('the addresses', () => {
  const hostsIn = (code: string) =>
    new Set(
      [...code.matchAll(/https?:\/\/([^/\s"'`\\?#]+)/g)].map((m) => m[1]!),
    )

  it.each(cases)(
    'come only from the distribution: $name',
    ({ distribution, service }) => {
      const plan = getDataPlan(distribution, service)
      const allowed = new Set([new URL(distribution.accessURL).host])
      const texts = [
        ...plan.recipes.flatMap((recipe) =>
          snippetLanguageIds.map((language) => recipe.code[language].code),
        ),
        ...plan.facts.map((fact) =>
          typeof fact.value === 'string'
            ? fact.value
            : JSON.stringify(fact.value),
        ),
      ]
      for (const text of texts) {
        expect([...hostsIn(text)].filter((host) => !allowed.has(host))).toEqual(
          [],
        )
      }
    },
  )

  it('follow another distribution without any other change', () => {
    const [a, b] = ['https://one.example.test', 'https://two.example.test']
    const first = getDataPlan(
      distribution({ name: 'opendatahub-content' }, `${a}/v1/Poi`),
      service(),
    )
    const second = getDataPlan(
      distribution({ name: 'opendatahub-content' }, `${b}/v1/Poi`),
      service(),
    )
    for (const language of snippetLanguageIds) {
      const before = first.recipes[1]!.code[language].code
      const after = second.recipes[1]!.code[language].code
      expect(before).toContain(a)
      expect(after).toBe(before.replaceAll(a, b))
    }
  })

  it('leave the endpoint of the data service out of the code', () => {
    const s = {
      ...service(),
      endpointURL: 'https://service.example.test/v1',
    } as SnippetService
    const plan = getDataPlan(named('content-optional').distribution, s)
    const all = plan.recipes.flatMap((recipe) =>
      snippetLanguageIds.map((language) => recipe.code[language].code),
    )
    expect(all.join('\n')).not.toContain('service.example.test')
  })
})

describe('the links of the data service', () => {
  it('are its documentation and its OpenAPI description, as written', () => {
    const plan = getDataPlan(
      named('content-optional').distribution,
      service({
        documentation: 'https://docs.example.test/api',
        endpointDescription: 'https://api.example.test/apispec',
      }),
    )
    expect(plan.links).toEqual([
      { kind: 'documentation', href: 'https://docs.example.test/api' },
      { kind: 'description', href: 'https://api.example.test/apispec' },
    ])
  })

  it('are left out when the service has none, has no service, or the address is not a web address', () => {
    expect(
      getDataPlan(named('content-optional').distribution, service()).links,
    ).toEqual([])
    expect(getDataPlan(named('gtfs').distribution).links).toEqual([])
    expect(
      getDataPlan(
        named('content-optional').distribution,
        service({ documentation: 'javascript:alert(1)' }),
      ).links,
    ).toEqual([])
  })
})

describe('the code for an address with characters a tool refuses', () => {
  const { distribution, service } = named('content-odd-url')
  const [tryIt, all] = getDataPlan(distribution, service).recipes

  it('is read by curl with -g, in every call', () => {
    for (const { distribution, service } of cases) {
      for (const recipe of getDataPlan(distribution, service).recipes) {
        const calls = recipe.code.curl.code
          .split('\n')
          .flatMap((line) => line.match(/curl [^|)]*/g) ?? [])
          .filter((call) => call.startsWith('curl '))
        expect(calls.length).toBeGreaterThan(0)
        for (const call of calls) expect(call).toMatch(/^curl -g /)
      }
    }
  })

  it('is percent-encoded in Java and Python, where the literal must be a valid URI, and untouched elsewhere', () => {
    for (const recipe of [tryIt!, all!]) {
      expect(recipe.code.java.code).toContain('TagIds.%5B%5D')
      expect(recipe.code.java.code).toContain('filter=%7Ba%7Cb%7D')
      expect(recipe.code.python.code).toContain('TagIds.%5B%5D')
      expect(recipe.code.curl.code).toContain('TagIds.[]')
      expect(recipe.code.javascript.code).toContain('TagIds.[]')
      expect(recipe.code.go.code).toContain('TagIds.[]')
    }
  })

  it('replaces a page size spelled in another case and drops the fragment', () => {
    for (const language of snippetLanguageIds) {
      const code = all!.code[language].code
      expect(code).not.toContain('PageSize=7')
      expect(code).not.toContain('#top')
      expect(code).toContain('pagesize=100')
    }
  })
})

describe('Try it in every language', () => {
  it.each(['content-optional', 'timeseries-optional'])(
    'prints the array of records and fails on an error status: %s',
    (name) => {
      const { distribution, service } = named(name)
      const field = name.startsWith('content') ? 'Items' : 'data'
      const code = getDataPlan(distribution, service).recipes[0]!.code
      expect(code.curl.code).toContain(`.${field}[]`)
      expect(code.curl.code).toContain('--fail-with-body')
      expect(code.python.code).toContain(`page["${field}"]`)
      expect(code.javascript.code).toContain(`.${field}`)
      expect(code.javascript.code).toContain('!res.ok')
      expect(code.go.code).toContain(`page["${field}"]`)
      expect(code.go.code).toContain('log.Fatal(err)')
      expect(code.java.code).toContain(`.get("${field}")`)
      expect(code.java.code).toContain('statusCode() / 100 != 2')
      expect(code.java.code).toContain('Redirect.NORMAL')
    },
  )
})

describe('the token and the origin', () => {
  it('is bound to the origin of the access URL wherever the code follows an address', () => {
    for (const name of ['content-optional', 'content-closed']) {
      const { distribution, service } = named(name)
      const code = getDataPlan(distribution, service).recipes[1]!.code
      expect(code.curl.code).toContain(`origin='https://content.example.test'`)
      expect(code.curl.code).toContain('[[ "$url" == "$origin"/* ]]')
      expect(code.python.code).toContain('def headers_for(url)')
      expect(code.javascript.code).toContain('headersFor(url)')
      expect(code.go.code).toContain('sameOrigin(target)')
      expect(code.java.code).toContain('sameOrigin(uri)')
    }
    const feed = getDataPlan(named('gbfs').distribution, service()).recipes[1]!
      .code
    expect(feed.curl.code).toContain('[[ "$url" == "$origin"/* ]]')
  })

  it('is taken off a redirect to another origin', () => {
    const { distribution, service } = named('content-optional')
    const code = getDataPlan(distribution, service).recipes[0]!.code
    expect(code.python.code).toContain('remove_header("Authorization")')
    expect(code.go.code).toContain('req.Header.Del("Authorization")')
  })

  it('has no origin logic where there is no token', () => {
    const { distribution, service } = named('content-no-token')
    for (const recipe of getDataPlan(distribution, service).recipes) {
      for (const language of snippetLanguageIds) {
        const code = recipe.code[language].code
        expect(code).not.toMatch(/origin|ORIGIN|sameOrigin|headers_for/)
      }
    }
  })
})

describe('the notes follow the address', () => {
  const textsOf = (plan: GetDataPlan) => plan.notes.map((note) => note.id)

  it('say that the address has characters a shell reads only when it has them', () => {
    const plain = getDataPlan(
      distribution(
        { name: 'opendatahub-timeseries' },
        'https://series.example.test/v2/flat/ParkingStation',
      ),
      service(),
    )
    expect(textsOf(plain)).not.toContain('timeseries.noteQuote')
    const star = getDataPlan(
      named('timeseries-latest-closed').distribution,
      service(),
    )
    expect(textsOf(star)).toContain('timeseries.noteQuote')
  })

  it('describe the latest values and the flat answer only for an address that has them', () => {
    const latest = getDataPlan(
      named('timeseries-latest-closed').distribution,
      service(),
    )
    expect(latest.returns.id).toBe('timeseries.returnsLatest')
    const stations = getDataPlan(
      distribution(
        { name: 'opendatahub-timeseries' },
        'https://series.example.test/v2/tree/ParkingStation',
      ),
      service(),
    )
    expect(stations.returns.id).toBe('timeseries.returnsStations')
    expect(stations.facts[2]!.value).toBe(
      'application/json: offset, limit, data[]',
    )
    expect(latest.facts[2]!.value).toEqual({ id: 'timeseries.responseFlat' })
  })

  it('mention the operator only for an address that selects one', () => {
    const withDataset = getDataPlan(named('siri').distribution)
    expect(textsOf(withDataset)).toContain('siri.noteDataset')
    const without = getDataPlan(
      distribution({ name: 'siri' }, 'https://siri.example.test/vm'),
    )
    expect(textsOf(without)).not.toContain('siri.noteDataset')
  })
})
