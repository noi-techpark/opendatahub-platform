import { setupServer } from 'msw/node'
import { catalogHandlers } from './catalog.ts'
import { engineHandlers } from './engine.ts'

export const server = setupServer(...catalogHandlers, ...engineHandlers)
