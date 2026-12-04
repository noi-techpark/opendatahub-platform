import { setupServer } from 'msw/node'
import { catalogHandlers } from './catalog.ts'
import { changelogHandlers } from './changelog.ts'
import { engineHandlers } from './engine.ts'

export const server = setupServer(
  ...catalogHandlers,
  ...changelogHandlers,
  ...engineHandlers,
)
