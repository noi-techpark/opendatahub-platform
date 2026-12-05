import type { CatalogClient } from '@opendatahub/api'
import { result } from '../errors.ts'
import { localized } from '../text.ts'
import type { ChangelogSubjectType, Language } from '../types.ts'
import { parseSubjectKey, subjectKey } from './subjects.ts'

/** A record of the catalog a changelog entry may name, as a picker offers it. */
export interface SubjectOption {
  key: string
  type: ChangelogSubjectType
  id: string
  name: string
}

const pageSize = 200

/** Every page of a paged list, one after the other; the lists are small enough to hold whole. */
async function allPages<T>(
  read: (page: number) => Promise<{ items: T[]; totalPages: number }>,
) {
  const first = await read(1)
  const items = [...first.items]
  for (let page = 2; page <= first.totalPages; page++) {
    items.push(...(await read(page)).items)
  }
  return items
}

type Loader = (
  client: CatalogClient,
  lang: Language,
  signal?: AbortSignal,
) => Promise<SubjectOption[]>

const option = (type: ChangelogSubjectType, id: string, name: string) => ({
  key: subjectKey({ type, id }),
  type,
  id,
  name,
})

const loaders: Record<ChangelogSubjectType, Loader> = {
  dataset: async (client, lang, signal) =>
    (
      await allPages(async (pagenumber) =>
        result(
          await client.GET('/v1/datasets', {
            params: {
              query: { sort: 'title', lang, pagenumber, pagesize: pageSize },
            },
            signal,
          }),
        ),
      )
    ).map((dataset) =>
      option('dataset', dataset.id, localized(dataset.detail, lang).title),
    ),
  distribution: async (client, lang, signal) =>
    (
      await allPages(async (pagenumber) =>
        result(
          await client.GET('/v1/distributions', {
            params: { query: { pagenumber, pagesize: pageSize } },
            signal,
          }),
        ),
      )
    ).map((distribution) =>
      option(
        'distribution',
        distribution.id,
        distribution.title[lang] ?? distribution.title.en,
      ),
    ),
  provider: async (client, _lang, signal) =>
    result(await client.GET('/v1/providers', { signal })).items.map(
      (provider) => option('provider', provider.id, provider.name),
    ),
  'data-service': async (client, lang, signal) =>
    result(await client.GET('/v1/data-services', { signal })).items.map(
      (service) =>
        option(
          'data-service',
          service.id,
          localized(service.detail, lang).title,
        ),
    ),
  tool: async (client, lang, signal) =>
    result(await client.GET('/v1/tools', { signal })).items.map((tool) =>
      option('tool', tool.id, localized(tool.detail, lang).title),
    ),
}

/** The records a picker offers, and the types whose list could not be read. */
export interface SubjectRegistry {
  options: SubjectOption[]
  unavailable: ChangelogSubjectType[]
}

/**
 * The records of these types a changelog entry may name, read from the catalog's public lists, in
 * the order of `types` and then as each list orders them. A list that fails leaves its type
 * `unavailable` and the others stand; an aborted read throws.
 */
export async function loadSubjectOptions(
  client: CatalogClient,
  types: readonly ChangelogSubjectType[],
  lang: Language,
  signal?: AbortSignal,
): Promise<SubjectRegistry> {
  const lists = await Promise.allSettled(
    types.map((type) => loaders[type](client, lang, signal)),
  )
  signal?.throwIfAborted()
  return {
    options: lists.flatMap((list) =>
      list.status === 'fulfilled' ? list.value : [],
    ),
    unavailable: types.filter(
      (_, index) => lists[index]!.status === 'rejected',
    ),
  }
}

/**
 * What a picker shows for each option: `name · type`, with the id added where two options would
 * read the same, so every label names one record.
 */
export function subjectLabels(
  options: readonly SubjectOption[],
  typeLabel: (type: ChangelogSubjectType) => string,
): Map<string, string> {
  const plain = (option: SubjectOption) =>
    `${option.name} · ${typeLabel(option.type)}`
  const counts = new Map<string, number>()
  for (const option of options) {
    counts.set(plain(option), (counts.get(plain(option)) ?? 0) + 1)
  }
  return new Map(
    options.map((option) => {
      const label = plain(option)
      return [
        option.key,
        counts.get(label)! > 1 ? `${label} (${option.id})` : label,
      ]
    }),
  )
}

/** One row of a subject picker: the record's name, with its type as the muted second text. */
export interface SubjectChoice {
  value: string
  label: string
  description: string
}

/**
 * The rows a picker lists: each record by its name, with the id added where two records of one type
 * share it, so every label names one record of its type.
 */
export function subjectChoices(
  options: readonly SubjectOption[],
  typeLabel: (type: ChangelogSubjectType) => string,
): SubjectChoice[] {
  const named = (option: SubjectOption) => `${option.type}:${option.name}`
  const counts = new Map<string, number>()
  for (const option of options) {
    counts.set(named(option), (counts.get(named(option)) ?? 0) + 1)
  }
  return options.map((option) => ({
    value: option.key,
    label:
      counts.get(named(option))! > 1
        ? `${option.name} (${option.id})`
        : option.name,
    description: typeLabel(option.type),
  }))
}

/**
 * The `type:id` key a picker's text names: an option's label, a key typed out, or, within one
 * type, an id or a name only one record of the type has. While that type's list is unavailable a
 * typed id is taken as it is, and the catalog decides on save whether it names a record.
 */
export function resolveSubject(
  text: string,
  registry: SubjectRegistry,
  labels: ReadonlyMap<string, string>,
  type?: ChangelogSubjectType,
): string | undefined {
  const value = text.trim()
  if (!value) return undefined
  const options = registry.options.filter(
    (option) => !type || option.type === type,
  )
  const byLabel = options.find((option) => labels.get(option.key) === value)
  if (byLabel) return byLabel.key
  const parsed = parseSubjectKey(value)
  if (parsed && (!type || parsed.type === type)) {
    const known = options.some((option) => option.key === value)
    if (known || registry.unavailable.includes(parsed.type)) return value
  }
  if (!type) return undefined
  const byId = options.find((option) => option.id === value)
  if (byId) return byId.key
  const named = options.filter((option) => option.name === value)
  if (named.length === 1) return named[0]!.key
  return registry.unavailable.includes(type)
    ? subjectKey({ type, id: value })
    : undefined
}
