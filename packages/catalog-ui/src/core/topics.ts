/**
 * The searches the entry points suggest, by the key of their label and the text they search for.
 * The labels are messages (`discovery.home.topics.<key>`); the text is what the catalog is asked.
 */
export const topicQueries = {
  parking: 'parking',
  charging: 'charging',
  bikes: 'bike sharing',
  hiking: 'hiking',
  transport: 'public transport',
  air: 'air quality',
} as const

export type TopicKey = keyof typeof topicQueries
