import type { Page } from '@playwright/test'

/** The example of `getEngineQueues` in the orchestrator contract: probe in backlog, content running. */
export const queuesExample = {
  generatedAt: '2026-12-01T10:15:00Z',
  flows: [
    {
      flow: 'probe',
      description:
        'Probe the access URL of a distribution and record its health.',
      current: true,
      cap: 12,
      revisions: [3],
      running: 12,
      queued: 219,
      oldestQueuedAt: '2026-12-01T10:08:30Z',
      oldestQueuedSeconds: 390,
      state: 'backlog',
      endedLast15Minutes: 342,
      endedLastHour: 1370,
      failedLastHour: 4,
      averageWaitSeconds: 390.2,
      averageDurationSeconds: 21.4,
    },
    {
      flow: 'content',
      description:
        'Crawl a content API endpoint, extract record geometry and schema, write the content slice.',
      current: true,
      cap: 4,
      revisions: [7],
      running: 1,
      queued: 0,
      state: 'running',
      endedLast15Minutes: 2,
      endedLastHour: 9,
      failedLastHour: 0,
      averageWaitSeconds: 0.4,
      averageDurationSeconds: 48.9,
    },
  ],
  totals: {
    running: 13,
    queued: 219,
    capacity: 16,
    oldestQueuedAt: '2026-12-01T10:08:30Z',
    oldestQueuedSeconds: 390,
    endedLast15Minutes: 344,
    endedLastHour: 1379,
    failedLastHour: 4,
  },
  stepPools: [
    {
      pool: 'builtin',
      label: 'Builtin steps (I/O and writes)',
      queue: 'catalog.engine.steps.builtin',
      queued: 3,
      running: 20,
      oldestQueuedAt: '2026-12-01T10:14:58Z',
      oldestQueuedSeconds: 2,
    },
    {
      pool: 'compute',
      label: 'Go steps (compute)',
      queue: 'catalog.engine.steps.compute',
      queued: 0,
      running: 1,
    },
    {
      pool: 'script',
      label: 'Scripts',
      queue: 'catalog.engine.steps.script',
      queued: 0,
      running: 0,
    },
  ],
  databasePools: [
    {
      pool: 'engine',
      label: 'Background work (runner, scheduler, sweeps)',
      acquired: 6,
      idle: 0,
      max: 6,
      waitedAcquires: 15230,
      acquireWaitSeconds: 812.5,
    },
    {
      pool: 'api',
      label: 'HTTP handlers',
      acquired: 1,
      idle: 3,
      max: 4,
      waitedAcquires: 2,
      acquireWaitSeconds: 0.1,
    },
  ],
}

/** Answers the queues with the contract example, so a backlog shows whatever the stack is doing. */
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
