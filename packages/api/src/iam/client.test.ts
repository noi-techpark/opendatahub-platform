import { describe, expect, it, vi } from 'vitest'
import { createIamClient } from './client.ts'
import { IamError, type Me } from './types.ts'

const iamUrl = 'http://account.localhost:8800'

function client(respond: (input: string, init?: RequestInit) => Response) {
  const send = vi.fn(
    async (input: Request | string | URL, init?: RequestInit) =>
      respond(String(input), init),
  )
  return {
    iam: createIamClient({ iamUrl }, { fetch: send as typeof fetch }),
    send,
  }
}

const me: Me = {
  id: 'u1',
  username: 'anna',
  firstName: 'Anna',
  lastName: 'Pichler',
  name: 'Anna Pichler',
  email: 'anna@example.org',
  emailVerified: true,
  locale: null,
}

describe('the IAM client', () => {
  it('reads /v1/me', async () => {
    const { iam, send } = client(() => Response.json(me))
    expect(await iam.me()).toEqual(me)
    expect(send.mock.calls[0]![0]).toBe(`${iamUrl}/v1/me`)
  })

  it('changes the names with PATCH /v1/me and answers the person', async () => {
    const changed = { ...me, firstName: 'Annika', name: 'Annika Pichler' }
    const { iam, send } = client(() => Response.json(changed))
    expect(await iam.changeName({ firstName: 'Annika' })).toEqual(changed)
    const [url, init] = send.mock.calls[0]!
    expect(url).toBe(`${iamUrl}/v1/me`)
    expect(init?.method).toBe('PATCH')
    expect(init?.body).toBe('{"firstName":"Annika"}')
  })

  it('reads what the account may change from /v1/me/account', async () => {
    const capabilities = {
      canChangeName: true,
      canChangeEmail: false,
      canChangePassword: false,
    }
    const { iam, send } = client(() => Response.json(capabilities))
    expect(await iam.accountCapabilities()).toEqual(capabilities)
    expect(send.mock.calls[0]![0]).toBe(`${iamUrl}/v1/me/account`)
  })

  it('changes the password with PUT /v1/me/password and reports whether the other sessions ended', async () => {
    const { iam, send } = client(() =>
      Response.json({ otherSessionsEnded: true }),
    )
    expect(
      await iam.changePassword({ currentPassword: 'old', newPassword: 'new' }),
    ).toEqual({ otherSessionsEnded: true })
    const [url, init] = send.mock.calls[0]!
    expect(url).toBe(`${iamUrl}/v1/me/password`)
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({
      currentPassword: 'old',
      newPassword: 'new',
    })
  })

  it('carries the backend explanation of a refused password in the error', async () => {
    const { iam } = client(() =>
      Response.json(
        {
          error: 'password_policy',
          message: 'Invalid password: minimum length 12.',
        },
        { status: 400 },
      ),
    )
    await expect(
      iam.changePassword({ currentPassword: 'old', newPassword: 'short' }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'password_policy',
      message: 'Invalid password: minimum length 12.',
    })
  })

  it('requests an email change with POST /v1/me/email, which answers 202 with a body it ignores', async () => {
    const { iam, send } = client(() =>
      Response.json({ status: 'confirmation_sent' }, { status: 202 }),
    )
    await iam.changeEmail({
      email: 'new@example.org',
      currentPassword: 'secret',
    })
    const [url, init] = send.mock.calls[0]!
    expect(url).toBe(`${iamUrl}/v1/me/email`)
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({
      email: 'new@example.org',
      currentPassword: 'secret',
    })
  })

  it('confirms an email change with the mailed token and answers the person as IAM now holds them', async () => {
    const { iam, send } = client(() =>
      Response.json({ ...me, email: 'new@example.org' }),
    )
    expect((await iam.confirmEmail('a.b.c')).email).toBe('new@example.org')
    const [url, init] = send.mock.calls[0]!
    expect(url).toBe(`${iamUrl}/v1/me/email/confirm`)
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ token: 'a.b.c' })
  })

  it('reports a link IAM refuses as an error with its code', async () => {
    const { iam } = client(() =>
      Response.json({ error: 'invalid_token', message: 'x' }, { status: 400 }),
    )
    await expect(iam.confirmEmail('a.b.c')).rejects.toMatchObject({
      status: 400,
      code: 'invalid_token',
    })
  })

  it('saves the language with PUT /v1/me/preferences', async () => {
    const { iam, send } = client(() => Response.json({ locale: 'it' }))
    expect(await iam.putPreferences({ locale: 'it' })).toEqual({ locale: 'it' })
    const [url, init] = send.mock.calls[0]!
    expect(url).toBe(`${iamUrl}/v1/me/preferences`)
    expect(init?.method).toBe('PUT')
    expect(init?.body).toBe('{"locale":"it"}')
  })

  it('reads the tools the user may open from /v1/me/apps', async () => {
    const apps = [
      {
        id: 'console',
        label: 'Console',
        url: 'https://c.example',
        icon: null,
        description: { en: 'The private area.' },
        open: true,
      },
    ]
    const { iam, send } = client(() => Response.json(apps))
    expect(await iam.apps()).toEqual(apps)
    expect(send.mock.calls[0]![0]).toBe(`${iamUrl}/v1/me/apps`)
  })

  it('reads a tool without a description as one with none', async () => {
    const apps = [
      { id: 'x', label: 'X', url: 'https://x.example', icon: null, open: true },
    ]
    const { iam } = client(() => Response.json(apps))
    expect((await iam.apps())[0]!.description).toEqual({})
  })

  it('reads the roles per API client from /v1/me/access', async () => {
    const access = [
      {
        clientId: 'opendatahub-catalog',
        label: 'Catalog',
        roles: [{ name: 'catalog-editor', inherited: false }],
      },
    ]
    const { iam, send } = client(() => Response.json(access))
    expect(await iam.access()).toEqual(access)
    expect(send.mock.calls[0]![0]).toBe(`${iamUrl}/v1/me/access`)
  })

  it('lists every API client a token can be scoped to from /v1/apis', async () => {
    const apis = [{ clientId: 'opendatahub-catalog', label: 'Catalog' }]
    const { iam, send } = client(() => Response.json(apis))
    expect(await iam.apis()).toEqual(apis)
    expect(send.mock.calls[0]![0]).toBe(`${iamUrl}/v1/apis`)
  })

  it('reads a null list as none', async () => {
    const { iam } = client(() => Response.json(null))
    expect(await iam.apps()).toEqual([])
    expect(await iam.access()).toEqual([])
    expect(await iam.apis()).toEqual([])
  })

  it('lists, creates and revokes tokens', async () => {
    const calls: string[] = []
    const { iam } = client((input, init) => {
      calls.push(`${init?.method} ${input.slice(iamUrl.length)}`)
      if (init?.method === 'POST') {
        return Response.json(
          { token: { id: 't1' }, secret: 's3cret' },
          { status: 201 },
        )
      }
      if (init?.method === 'DELETE') return new Response(null, { status: 204 })
      return Response.json(null)
    })
    expect(await iam.listTokens()).toEqual([])
    const created = await iam.createToken({
      name: 'ci',
      grants: { 'opendatahub-catalog': ['catalog-editor'] },
      expiresInDays: 30,
    })
    expect(created.secret).toBe('s3cret')
    await iam.revokeToken('t 1')
    expect(calls).toEqual([
      'GET /v1/me/tokens',
      'POST /v1/me/tokens',
      'DELETE /v1/me/tokens/t%201',
    ])
  })

  it('sends the token request as JSON', async () => {
    const { iam, send } = client(() =>
      Response.json({ token: {}, secret: 'x' }),
    )
    await iam.createToken({ name: 'ci', grants: {} })
    const init = send.mock.calls[0]![1]!
    expect(new Headers(init.headers).get('Content-Type')).toBe(
      'application/json',
    )
    expect(JSON.parse(String(init.body))).toEqual({ name: 'ci', grants: {} })
  })

  it('reads, writes and deletes one data namespace with its version', async () => {
    const { iam, send } = client((_input, init) =>
      init?.method === 'DELETE'
        ? new Response(null, { status: 204 })
        : Response.json({ layout: [1] }, { headers: { ETag: '"3"' } }),
    )
    expect(await iam.getData('console.dashboard')).toEqual({
      data: { layout: [1] },
      version: '"3"',
    })
    expect(await iam.putData('console.dashboard', { layout: [1] })).toEqual({
      data: { layout: [1] },
      version: '"3"',
    })
    await iam.deleteData('console.dashboard')
    expect(send.mock.calls.map((call) => call[0])).toEqual(
      Array(3).fill(`${iamUrl}/v1/me/data/console.dashboard`),
    )
  })

  it('writes only over the version it read, or only to create', async () => {
    const { iam, send } = client(() =>
      Response.json({}, { headers: { ETag: '"3"' } }),
    )
    await iam.putData('console.dashboard', {}, { ifMatch: '"3"' })
    await iam.putData('console.dashboard', {}, { create: true })
    await iam.putData('console.dashboard', {})
    const sent = send.mock.calls.map((call) => new Headers(call[1]?.headers))
    expect(sent[0]!.get('If-Match')).toBe('"3"')
    expect(sent[1]!.get('If-None-Match')).toBe('*')
    expect(sent[2]!.has('If-Match') || sent[2]!.has('If-None-Match')).toBe(
      false,
    )
  })

  it('keeps a weak validator strong, and refuses a namespace that came without a version', async () => {
    const weak = client(() => Response.json({}, { headers: { ETag: 'W/"3"' } }))
    expect((await weak.iam.getData('console.dashboard'))!.version).toBe('"3"')
    await weak.iam.putData('console.dashboard', {}, { ifMatch: 'W/"3"' })
    expect(
      new Headers(weak.send.mock.calls[1]![1]?.headers).get('If-Match'),
    ).toBe('"3"')
    const bare = client(() => Response.json({}))
    await expect(bare.iam.getData('console.dashboard')).rejects.toMatchObject({
      code: 'no_version',
    })
    await expect(
      bare.iam.putData('console.dashboard', {}, { ifMatch: '' }),
    ).rejects.toThrow('needs the version')
    expect(bare.send).toHaveBeenCalledTimes(1)
  })

  it('raises a stale conditional write as a 412 IamError', async () => {
    const { iam } = client(() =>
      Response.json(
        { error: 'precondition_failed', message: 'Read it again.' },
        { status: 412 },
      ),
    )
    await expect(
      iam.putData('console.dashboard', {}, { ifMatch: '"1"' }),
    ).rejects.toMatchObject({ status: 412, code: 'precondition_failed' })
  })

  it('answers undefined for a namespace nothing is stored under', async () => {
    const { iam } = client(() =>
      Response.json(
        { error: 'not_found', message: 'Nothing stored.' },
        { status: 404 },
      ),
    )
    expect(await iam.getData('console.dashboard')).toBeUndefined()
  })

  it('raises IAM errors with their code and message', async () => {
    const { iam } = client(() =>
      Response.json(
        {
          error: 'name_taken',
          message: 'You already have a token with that name.',
        },
        { status: 409 },
      ),
    )
    const failure = await iam
      .createToken({ name: 'ci', grants: {} })
      .catch((e) => e)
    expect(failure).toBeInstanceOf(IamError)
    expect(failure).toMatchObject({ status: 409, code: 'name_taken' })
    expect(failure.message).toBe('You already have a token with that name.')
  })

  it('survives an error body that is not JSON', async () => {
    const { iam } = client(() => new Response('bad gateway', { status: 502 }))
    await expect(iam.me()).rejects.toMatchObject({
      status: 502,
      message: 'IAM answered 502.',
    })
  })

  it('lets a 200 that is not JSON reject with the parse error, not as an IAM answer', async () => {
    const { iam } = client(() => new Response('<html>', { status: 200 }))
    await expect(iam.listTokens()).rejects.toBeInstanceOf(SyntaxError)
  })
})
