import { noOptions } from './options.ts'
import type { ConsoleManifest } from './types.ts'

type SampleWidget = Omit<ConsoleManifest, 'source'>

const figure = {
  sample: true,
  category: 'charts',
  defaultSize: { w: 3, h: 2 },
  // Three columns also keep the figures two to a row on the six-column grid.
  minSize: { w: 3, h: 2 },
  maxSize: { w: 6, h: 3 },
  // A figure is small at any width it has on the wide grid, so a phone shows two to a row.
  narrow: { xs: { w: 1 } },
  options: noOptions,
} as const satisfies Partial<SampleWidget>

/** Widgets of the standard dashboard whose figures are example data until the APIs behind them exist. */
export const sampleWidgets: SampleWidget[] = [
  {
    ...figure,
    id: 'console.sample.requests',
    title: 'My API requests',
    description:
      'Your calls to the APIs in the last 30 days, with the change from the 30 days before. Shows example data.',
  },
  {
    ...figure,
    id: 'console.sample.rate-limit',
    title: 'Rate limit today',
    description:
      'How much of your daily request limit is used. Shows example data.',
  },
  {
    ...figure,
    id: 'console.sample.success',
    title: 'Successful calls',
    description:
      'The share of your calls that succeeded, and what failed. Shows example data.',
  },
  {
    ...figure,
    id: 'console.sample.datasets-count',
    title: 'Datasets in use',
    description:
      'One figure: how many datasets your tokens call, and whether one is retiring. Shows example data.',
  },
  {
    sample: true,
    id: 'console.sample.requests-per-day',
    title: 'My requests per day',
    description:
      'A line per token for the last 30 days, with the values of a day on hover. Shows example data.',
    category: 'charts',
    defaultSize: { w: 8, h: 4 },
    minSize: { w: 4, h: 3 },
    narrow: { md: { w: 6 }, xs: { w: 2 } },
    options: noOptions,
  },
  {
    sample: true,
    id: 'console.sample.datasets',
    title: 'Datasets I use',
    description:
      'A table of the datasets you call: whether each is up to date, when it changed and how often you call it. Shows example data.',
    category: 'account',
    defaultSize: { w: 7, h: 6 },
    // The table needs half the grid; on the six-column grid that is the full width.
    minSize: { w: 6, h: 4 },
    narrow: { xs: { w: 2, h: 7 } },
    options: noOptions,
  },
  {
    sample: true,
    id: 'console.sample.new-datasets',
    title: 'New datasets',
    description:
      'The datasets added most recently, with their category. Shows example data.',
    category: 'updates',
    defaultSize: { w: 6, h: 3 },
    minSize: { w: 3, h: 2 },
    narrow: { md: { w: 6 }, xs: { w: 2, h: 4 } },
    options: noOptions,
  },
]
