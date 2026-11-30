/** The part of a feed's line the one-line summary of a map's feeds reads. */
export interface LiveSummaryLine {
  state: 'waiting' | 'ok' | 'error'
  count: number
  updatedAt: number | undefined
}

export interface LiveSummary {
  /** `warning` as soon as one feed cannot be read; `waiting` until the first answer of any. */
  state: 'waiting' | 'live' | 'warning'
  feeds: number
  vehicles: number
  /** Feeds that could not be read. */
  problems: number
  /** The oldest answer among the feeds that were read: the age the whole map can be trusted to. */
  updatedAt: number | undefined
}

export function summarizeLive(lines: readonly LiveSummaryLine[]): LiveSummary {
  const answered = lines.filter((line) => line.state === 'ok')
  const problems = lines.filter((line) => line.state === 'error').length
  const times = answered.flatMap((line) =>
    line.updatedAt === undefined ? [] : [line.updatedAt],
  )
  const state =
    problems > 0 ? 'warning' : answered.length > 0 ? 'live' : 'waiting'
  return {
    state,
    feeds: lines.length,
    vehicles: answered.reduce((sum, line) => sum + line.count, 0),
    problems,
    updatedAt: times.length > 0 ? Math.min(...times) : undefined,
  }
}

export type LiveChipKey =
  | 'label'
  | 'waiting'
  | 'feeds'
  | 'vehicles'
  | 'vehiclesOne'
  | 'notRead'
  | 'notReadOne'

/** Turns a message key and its values into text; each app brings its own messages. */
export type LiveSay = (
  key: LiveChipKey,
  values?: Record<string, string | number>,
) => string

const separator = ' · '

/** The one line over the map: "Live · 3 feeds · 154 vehicles · 1 feed not read · just now". */
export function liveChipText(
  summary: LiveSummary,
  say: LiveSay,
  age: string,
): string {
  if (summary.state === 'waiting') return say('waiting')
  const answered = summary.updatedAt !== undefined
  const parts = [say('label')]
  if (summary.feeds > 1) parts.push(say('feeds', { count: summary.feeds }))
  if (answered) {
    parts.push(
      say(summary.vehicles === 1 ? 'vehiclesOne' : 'vehicles', {
        count: summary.vehicles,
      }),
    )
  }
  if (summary.problems > 0) {
    parts.push(
      say(summary.problems === 1 ? 'notReadOne' : 'notRead', {
        count: summary.problems,
      }),
    )
  }
  if (answered && age) parts.push(age)
  return parts.join(separator)
}

/** What a screen reader hears when the chip changes state; it carries no counts or ages, which change at every read. */
export function liveAnnouncement(summary: LiveSummary, say: LiveSay): string {
  if (summary.state === 'warning') {
    return say(summary.problems === 1 ? 'notReadOne' : 'notRead', {
      count: summary.problems,
    })
  }
  return say(summary.state === 'live' ? 'label' : 'waiting')
}
