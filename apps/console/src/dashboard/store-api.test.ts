import { describe, expect, it, vi } from 'vitest'
import {
  carsharingHash,
  carsharingId,
  descriptor,
  storeApi,
  storeCdn,
} from '../../test/store.ts'
import { lookupStoreWidget } from './store-api.ts'

const settings = {
  apiUrl: storeApi,
  origins: [storeCdn],
  requireHttps: true,
  trustedTags: new Set(['odh-map-view']),
}

function answering(body: unknown, status = 200) {
  return vi.fn(async () =>
    Response.json(body, { status }),
  ) as unknown as typeof fetch
}

describe('lookupStoreWidget', () => {
  it('reads the descriptor of the exact version, without credentials', async () => {
    const fetcher = answering(descriptor())
    const result = await lookupStoreWidget(
      settings,
      carsharingId,
      'c577cd12',
      fetcher,
    )
    expect(fetcher).toHaveBeenCalledWith(
      `${storeApi}/webcomponent/${carsharingId}/descriptor/c577cd12`,
      expect.objectContaining({
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      }),
    )
    expect(result).toMatchObject({
      ok: true,
      widget: {
        ref: {
          id: carsharingId,
          version: 'c577cd12',
          tag: 'carsharing-widget',
          integrity: [carsharingHash],
          title: 'Carsharing',
        },
        publisher: 'Simon Dalvai, NOI S.p.A',
        sizeKb: 564,
        scripts: [
          {
            url: `${storeCdn}/dist/${carsharingId}/c577cd12/carsharing.min.js`,
            integrity: carsharingHash,
            module: true,
          },
        ],
      },
    })
  })

  it.each([
    [
      'a script without a hash',
      { scripts: [{ ...descriptor().scripts[0], integrity: null }] },
      'no-integrity',
    ],
    [
      'a script on another origin',
      {
        scripts: [
          { ...descriptor().scripts[0], url: 'https://evil.example/x.js' },
        ],
      },
      'origin',
    ],
    [
      'a plain http script',
      {
        scripts: [
          {
            ...descriptor().scripts[0],
            url: storeCdn.replace('https', 'http') + '/x.js',
          },
        ],
      },
      'origin',
    ],
    ['another version', { versionTag: 'newer' }, 'version'],
    [
      'another component',
      { uuid: '00000000-0000-4000-8000-000000000000' },
      'version',
    ],
    ['a tag that is no element name', { tagName: 'script' }, 'malformed'],
    ['no script', { scripts: [] }, 'malformed'],
    [
      'a nomodule fallback alone',
      {
        scripts: [{ ...descriptor().scripts[0], parameter: 'nomodule=""' }],
      },
      'malformed',
    ],
  ])('refuses %s', async (_name, overrides, failure) => {
    const result = await lookupStoreWidget(
      settings,
      carsharingId,
      'c577cd12',
      answering(descriptor(overrides)),
    )
    expect(result).toEqual({ ok: false, failure })
  })

  it('neither loads nor pins the nomodule fallback of a module build', async () => {
    const module = descriptor().scripts[0]!
    const fallback = {
      ...module,
      url: `${storeCdn}/dist/${carsharingId}/c577cd12/carsharing.js`,
      integrity: `sha384-${'F'.repeat(64)}`,
      parameter: 'nomodule',
    }
    const result = await lookupStoreWidget(
      settings,
      carsharingId,
      'c577cd12',
      answering(descriptor({ scripts: [module, fallback] })),
    )
    expect(result).toMatchObject({
      ok: true,
      widget: {
        ref: { integrity: [carsharingHash] },
        scripts: [{ url: module.url, module: true }],
      },
    })
  })

  it('refuses a version whose element takes the name of a trusted widget', async () => {
    expect(
      await lookupStoreWidget(
        settings,
        carsharingId,
        'c577cd12',
        answering(descriptor({ tagName: 'odh-map-view' })),
      ),
    ).toEqual({ ok: false, failure: 'trusted' })
  })

  it('tells an unknown version from an unreachable store', async () => {
    expect(
      await lookupStoreWidget(
        settings,
        carsharingId,
        'c577cd12',
        answering({}, 404),
      ),
    ).toEqual({ ok: false, failure: 'not-found' })
    const offline = vi.fn(async () => {
      throw new TypeError('offline')
    }) as unknown as typeof fetch
    expect(
      await lookupStoreWidget(settings, carsharingId, 'c577cd12', offline),
    ).toEqual({
      ok: false,
      failure: 'unreachable',
    })
  })
})
