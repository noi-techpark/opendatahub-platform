import './config.ts'
import './touch-screen.ts'
import { Socket } from 'node:net'
import { createLocale } from '@opendatahub/i18n'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { config } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, expect, vi } from 'vitest'
import { session } from '../src/session.ts'
import { resetCatalogMocks } from './mocks/catalog.ts'
import { resetChangelogMocks } from './mocks/changelog.ts'
import { mockJwt, resetEngineMocks } from './mocks/engine.ts'
import { heldRoles } from './roles.ts'
import { server } from './mocks/server.ts'

// Every component reads its text from the messages, in English.
config.global.plugins = [
  createI18nPlugin(createLocale({ languages: ['en'], document: null })),
]

// The browser sends the Keycloak token and IAM turns it into one that carries the roles; the mock
// server reads the roles from the token it is sent, which is the person the test signed in as.
session.fetch = (input, init) => {
  const request = new Request(input, init)
  request.headers.set(
    'Authorization',
    `Bearer ${mockJwt(heldRoles(), 'carol')}`,
  )
  return fetch(request)
}

const network = vi.spyOn(Socket.prototype, 'connect').mockImplementation(() => {
  throw new Error('Real network connections are disabled in unit tests.')
})

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))

afterEach(() => {
  server.resetHandlers()
  resetCatalogMocks()
  resetChangelogMocks()
  resetEngineMocks()
  expect(network).not.toHaveBeenCalled()
  network.mockClear()
})

afterAll(() => {
  server.close()
  network.mockRestore()
})
