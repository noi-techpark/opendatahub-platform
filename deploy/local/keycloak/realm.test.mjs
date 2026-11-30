import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = dirname(fileURLToPath(import.meta.url))
const files = readdirSync(dir).filter((name) => name.endsWith('.json'))

const realms = files.flatMap((name) => {
  const parsed = JSON.parse(readFileSync(join(dir, name), 'utf8'))
  return (Array.isArray(parsed) ? parsed : [parsed]).map((realm) => ({
    file: name,
    realm,
  }))
})

const clientsOf = ({ realm }) => realm.clients ?? []
const noi = realms.find(({ realm }) => realm.realm === 'noi')

test('realm files are present', () => {
  assert.ok(files.length > 0, 'no realm JSON in deploy/local/keycloak')
  assert.ok(noi, 'no realm named noi')
})

test('client descriptions fit Keycloak limit of 255 characters', () => {
  for (const entry of realms) {
    for (const client of clientsOf(entry)) {
      const length = (client.description ?? '').length
      assert.ok(
        length <= 255,
        `${entry.file}: client ${client.clientId} description is ${length} characters`,
      )
    }
  }
})

test('public clients use PKCE S256', () => {
  for (const entry of realms) {
    for (const client of clientsOf(entry).filter(
      (c) => c.publicClient === true,
    )) {
      assert.equal(
        client.attributes?.['pkce.code.challenge.method'],
        'S256',
        `${entry.file}: public client ${client.clientId} lacks PKCE S256`,
      )
    }
  }
})

for (const clientId of [
  'opendatahub-discovery',
  'opendatahub-console',
  'opendatahub-backoffice',
]) {
  test(`${clientId} adds the odh-iam audience`, () => {
    const client = clientsOf(noi).find((c) => c.clientId === clientId)
    assert.ok(client, `client ${clientId} is missing from realm noi`)
    const mapper = (client.protocolMappers ?? []).find(
      (m) =>
        m.protocolMapper === 'oidc-audience-mapper' &&
        (m.config?.['included.client.audience'] === 'odh-iam' ||
          m.config?.['included.custom.audience'] === 'odh-iam'),
    )
    assert.ok(
      mapper,
      `client ${clientId} has no oidc-audience-mapper for odh-iam`,
    )
  })
}

test('every client with a browser sign-in has a name and an absolute base URL for the theme to link back to', () => {
  const apps = clientsOf(noi).filter(
    (c) => c.publicClient === true && (c.redirectUris ?? []).length > 0,
  )
  for (const clientId of [
    'opendatahub-discovery',
    'opendatahub-console',
    'opendatahub-backoffice',
  ]) {
    assert.ok(
      apps.some((c) => c.clientId === clientId),
      `${clientId} is not a public client with redirect URIs`,
    )
  }
  for (const client of apps) {
    assert.ok(client.name, `${client.clientId} has no name`)
    assert.match(
      client.baseUrl ?? '',
      /^https?:\/\/[^/\s]+\//,
      `${client.clientId} has no absolute baseUrl`,
    )
  }
})

test('the theme links back only to an http(s) base URL, and to the site otherwise', () => {
  const template = readFileSync(
    join(dir, '../../keycloak-theme/opendatahub/login/template.ftl'),
    'utf8',
  )
  assert.match(template, /homeUrl\?matches\("https\?:\/\/\.\+", "i"\)/)
  assert.match(template, /homeUrl = "https:\/\/opendatahub\.com"/)
})

test('realm noi brokers the three identity providers', () => {
  const aliases = (noi.realm.identityProviders ?? []).map((idp) => idp.alias)
  for (const alias of ['noi-techpark', 'eurac-unibz', 'yanovis']) {
    assert.ok(
      aliases.includes(alias),
      `identity provider ${alias} is missing from realm noi`,
    )
  }
})

// Keycloak creates these clients and their roles itself on import.
const builtInClients = new Set(['realm-management', 'broker', 'account'])

test('user role grants name roles that exist', () => {
  for (const { file, realm } of realms) {
    const clientRoles = realm.roles?.client ?? {}
    const realmRoles = new Set(
      (realm.roles?.realm ?? []).map((role) => role.name),
    )
    for (const user of realm.users ?? []) {
      for (const [clientId, names] of Object.entries(user.clientRoles ?? {})) {
        if (builtInClients.has(clientId)) continue
        const defined = new Set(
          (clientRoles[clientId] ?? []).map((role) => role.name),
        )
        for (const name of names) {
          assert.ok(
            defined.has(name),
            `${file}: ${user.username} holds missing role ${clientId}/${name}`,
          )
        }
      }
      for (const name of user.realmRoles ?? []) {
        if (name.startsWith('default-roles-')) continue
        assert.ok(
          realmRoles.has(name),
          `${file}: ${user.username} holds missing realm role ${name}`,
        )
      }
    }
  }
})

test('every broker of noi matches a client of idp-dev', () => {
  const idp = realms.find(({ realm }) => realm.realm === 'idp-dev')
  assert.ok(idp, 'no realm named idp-dev')
  const brokers = new Map(
    clientsOf(idp).map((client) => [client.clientId, client]),
  )
  for (const provider of noi.realm.identityProviders ?? []) {
    const client = brokers.get(provider.config.clientId)
    assert.ok(
      client,
      `${provider.alias}: no idp-dev client ${provider.config.clientId}`,
    )
    assert.equal(
      client.secret,
      provider.config.clientSecret,
      `${provider.alias}: secret differs`,
    )
    const endpoint = `http://auth.localhost:8800/auth/realms/noi/broker/${provider.alias}/endpoint`
    assert.ok(
      client.redirectUris.includes(endpoint),
      `${provider.alias}: idp-dev client lacks ${endpoint}`,
    )
  }
})

// odh-iam is confidential and only IAM holds its secret; it checks a current password with the grant.
const passwordGrant = ['catalogctl', 'odh-iam']

test('only catalogctl and the confidential odh-iam have the password grant', () => {
  for (const { file, realm } of realms) {
    for (const client of realm.clients ?? []) {
      if (passwordGrant.includes(client.clientId)) continue
      assert.notEqual(
        client.directAccessGrantsEnabled,
        true,
        `${file}: ${client.clientId} has the password grant`,
      )
    }
  }
})

test('the catalog callers are confidential clients with a service account', () => {
  const callers = [
    'opendatahub-catalog-pipelines',
    'opendatahub-catalog-projection',
    'opendatahub-catalog-orchestrator',
    'opendatahub-catalog-seed',
    'catalogctl-ci',
  ]
  for (const clientId of callers) {
    const client = clientsOf(noi).find((c) => c.clientId === clientId)
    assert.ok(client, `client ${clientId} is missing from realm noi`)
    assert.equal(client.publicClient, false, `${clientId} is public`)
    assert.equal(
      client.serviceAccountsEnabled,
      true,
      `${clientId} has no service account`,
    )
    assert.ok(client.secret, `${clientId} has no secret`)
    const account = (noi.realm.users ?? []).find(
      (user) => user.serviceAccountClientId === clientId,
    )
    assert.ok(account, `${clientId} has no service account user`)
  }
})

test('the catalog service accounts hold exactly the roles they need', () => {
  const expected = {
    'opendatahub-catalog-pipelines': ['catalog-automation'],
    'opendatahub-catalog-projection': ['catalog-automation'],
    // The orchestrator only reads what the catalog serves publicly.
    'opendatahub-catalog-orchestrator': [],
    'opendatahub-catalog-seed': ['catalog-editor', 'pipeline-author'],
    'catalogctl-ci': ['pipeline-author'],
  }
  for (const [clientId, roles] of Object.entries(expected)) {
    const account = (noi.realm.users ?? []).find(
      (user) => user.serviceAccountClientId === clientId,
    )
    assert.ok(account, `${clientId} has no service account user`)
    assert.deepEqual(
      [...(account.clientRoles?.['opendatahub-catalog'] ?? [])].sort(),
      [...roles].sort(),
      `${clientId} holds the wrong catalog roles`,
    )
    assert.equal(
      Object.keys(account.clientRoles ?? {}).filter(
        (client) => client !== 'opendatahub-catalog',
      ).length,
      0,
      `${clientId} holds roles of other clients`,
    )
  }
})

test('IAM can manage users and check passwords for the console account changes', () => {
  const iam = clientsOf(noi).find((c) => c.clientId === 'odh-iam')
  assert.ok(iam, 'client odh-iam is missing from realm noi')
  assert.equal(iam.publicClient, false, 'odh-iam must stay confidential')
  assert.equal(iam.directAccessGrantsEnabled, true)
  const account = noi.realm.users.find(
    (u) => u.username === 'service-account-odh-iam',
  )
  assert.ok(
    account?.clientRoles?.['realm-management']?.includes('manage-users'),
  )
  assert.equal(noi.realm.smtpServer?.host, 'mailpit')
  assert.equal(
    noi.realm.emailTheme,
    undefined,
    'IAM mails the email change itself, so the realm needs no email theme',
  )
})
