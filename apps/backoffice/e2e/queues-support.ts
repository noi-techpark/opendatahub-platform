import type { Page } from '@playwright/test'
import { orchestratorExamples } from '../test/mocks/contract-examples.ts'

export const queuesExample = orchestratorExamples.getEngineQueues

/**
 * Answers the queues with the contract example (probe in backlog, content running), so a backlog
 * shows whatever the stack is doing.
 */
export async function mockQueues(page: Page) {
  await page.route(/\/orchestrator\/queues$/, (route) =>
    route.fulfill({
      status: 200,
      headers: {
        'content-type': 'application/json',
        'access-control-allow-origin':
          route.request().headers()['origin'] ?? '*',
        vary: 'Origin',
      },
      body: JSON.stringify(queuesExample),
    }),
  )
}
