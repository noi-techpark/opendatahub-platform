/*
 * The numbers behind the sample widgets (`WidgetManifest.sample`). Everything here is fixed at
 * import: a seeded generator stands in for randomness, so every load shows the same figures.
 */

const DAY_MS = 24 * 60 * 60 * 1000
const DAYS = 30

/** The last day of the example period; the data does not move with the clock. */
const LAST_DAY = Date.UTC(2026, 11, 8)

function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

/** UTC midnight of each of the 30 days, oldest first. */
export const exampleDays: readonly number[] = Array.from(
  { length: DAYS },
  (_, index) => LAST_DAY - (DAYS - 1 - index) * DAY_MS,
)

const weekly = [0.7, 1.05, 1.08, 1.06, 1.05, 1.0, 0.75]
const weekday = (day: number) => new Date(day).getUTCDay()

export interface ExampleToken {
  /** What the person called the token: data, not interface text. */
  name: string
  /** Requests per day, in thousands, for each of `exampleDays`. */
  values: readonly number[]
}

const random = seeded(11)

export const exampleTokens: readonly ExampleToken[] = [
  {
    name: 'Website',
    values: exampleDays.map(
      (day) => 3.9 * weekly[weekday(day)]! * (0.9 + random() * 0.2),
    ),
  },
  {
    name: 'Nightly import',
    values: exampleDays.map(() => 1.4 + random() * 0.05),
  },
  {
    name: 'Personal',
    values: exampleDays.map((day) => (weekday(day) % 6 ? 0.9 : 0.1) * random()),
  },
]

/** Requests per day over all tokens, in thousands. */
const requestsPerDay = exampleDays.map((_, index) =>
  exampleTokens.reduce((sum, token) => sum + token.values[index]!, 0),
)

const sum = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0)

/** Every request of the 30 days: what the figure says and the chart adds up to. */
export const exampleRequestTotal = Math.round(sum(requestsPerDay) * 1000)

/** The change from the 30 days before, as a fraction. */
export const exampleRequestsChange = 0.09

const lastDay = Math.round(requestsPerDay.at(-1)! * 1000)

/** Today is the last day of the chart; the limit is the round one under which that is about 62 percent. */
const dailyLimit = Math.ceil(lastDay / 0.62 / 500) * 500
export const exampleRateLimit = {
  used: lastDay,
  limit: dailyLimit,
  fraction: lastDay / dailyLimit,
}

const SUCCESS_RATE = 0.996
export const exampleSuccess = {
  rate: SUCCESS_RATE,
  errors: Math.round(exampleRequestTotal * (1 - SUCCESS_RATE)),
  /** The status code most of the errors have. */
  mostly: 429,
}

export type ExampleDatasetStatus = 'upToDate' | 'late' | 'retiring'

interface ExampleDataset {
  id: string
  status: ExampleDatasetStatus
  /** When it last changed, before the example's own today. */
  updated: { unit: 'minute' | 'day'; value: number; at?: number }
  /** The person's calls over the 30 days. */
  calls: number
}

/** The rows of the table of datasets the person uses; their words are the messages `dashboard.sample.datasetRows.<id>`. */
export const exampleDatasets = [
  {
    id: 'parking',
    status: 'upToDate',
    updated: { unit: 'minute', value: -1 },
    calls: 96_000,
  },
  {
    id: 'charging',
    status: 'upToDate',
    updated: { unit: 'minute', value: -3 },
    calls: 41_000,
  },
  {
    id: 'gtfs',
    status: 'upToDate',
    updated: { unit: 'day', value: 0, at: Date.UTC(2026, 11, 8, 4, 10) },
    calls: 22_000,
  },
  {
    id: 'weather',
    status: 'late',
    updated: { unit: 'day', value: -1 },
    calls: 14_000,
  },
  {
    id: 'eventsV1',
    status: 'retiring',
    updated: { unit: 'day', value: -2 },
    calls: 3_400,
  },
] as const satisfies readonly ExampleDataset[]

export type ExampleDatasetId = (typeof exampleDatasets)[number]['id']

const retiringDataset = exampleDatasets.find(
  ({ status }) => status === 'retiring',
)!

/** The dataset that is going away, when, and how often the person called it. */
export const exampleRetirement = {
  id: retiringDataset.id,
  date: Date.UTC(2027, 2, 31),
  calls: retiringDataset.calls,
}

/** How many datasets the person calls, and how many of them are retiring. */
export const exampleDatasetCount = {
  total: exampleDatasets.length,
  retiring: exampleDatasets.filter(({ status }) => status === 'retiring')
    .length,
}

/** Short trends drawn under the figures of the usage widgets. */
export const exampleTrends = {
  requests: requestsPerDay,
  success: [
    99.7, 99.8, 99.5, 99.7, 99.6, 99.4, 99.7, 99.8, 99.6, 99.5, 99.7, 99.6,
  ],
  datasets: [3, 3, 4, 4, 4, 4, 4, 5, 5, 5, 5, exampleDatasetCount.total],
} as const

export type ExampleCategory = 'mobility' | 'tourism'

/** The datasets added lately; their titles are the messages `dashboard.sample.newDatasets.items.<id>`. */
export const exampleNewDatasets = [
  { id: 'neogy', category: 'mobility', addedOn: Date.UTC(2026, 11, 3) },
  { id: 'snow', category: 'tourism', addedOn: Date.UTC(2026, 10, 24) },
  { id: 'bikeMerano', category: 'mobility', addedOn: Date.UTC(2026, 10, 17) },
  { id: 'hiking', category: 'tourism', addedOn: Date.UTC(2026, 10, 9) },
] as const satisfies readonly {
  id: string
  category: ExampleCategory
  addedOn: number
}[]

export type ExampleNewDatasetId = (typeof exampleNewDatasets)[number]['id']
