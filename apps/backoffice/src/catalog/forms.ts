import type { MessageKey } from '@opendatahub/i18n'
import { languageValues } from '../api/catalog.ts'
import type {
  Category,
  DataService,
  DataServiceAuthentication,
  DataServiceInput,
  Dataset,
  DatasetInput,
  Detail,
  Distribution,
  DistributionInput,
  Language,
  DistributionProvider,
  Lifecycle,
  Nature,
  Provider,
  ProviderInput,
  ProviderRef,
  StandardName,
  Tool,
  ToolInput,
} from '../api/types.ts'
import {
  areaPlaceholders,
  recordPlaceholders,
  toolPlaceholders,
} from './tools.ts'

/** A validation message by key, with the values the message interpolates. */
export interface FormError {
  key: MessageKey
  values?: Record<string, string | number>
}

export type Errors = Record<string, FormError>

export type DetailDraft = Record<
  Language,
  { title: string; description: string }
>

export interface DatasetDraft {
  id: string
  aliases: string
  detail: DetailDraft
  categories: Category[]
  tags: string
}

export interface DistributionDraft {
  id: string
  datasetId: string
  detail: DetailDraft
  providers: ProviderDraft[]
  standardName: StandardName
  standardVersion: string
  standardEntity: string
  mediaType: string
  nature: Nature
  lifecycle: Lifecycle
  accessURL: string
  accessService: string
}

/**
 * An organisation as a field names it while it is edited: the text shown, and the id of the registered
 * provider that text stands for. Without an id a non-empty text is a free-text organisation.
 */
export interface RefDraft {
  name: string
  id?: string
}

export interface ProviderDraft {
  provider: RefDraft
  technicalProvider: RefDraft
  license: string
  closed: boolean
  accessRequest: string
}

export interface RegistryDraft {
  id: string
  name: string
  description: Record<Language, string>
  profile: string
  website: string
  email: string
}

export interface DataServiceDraft {
  id: string
  detail: DetailDraft
  endpointURL: string
  endpointDescription: string
  documentation: string
  authentication: DataServiceAuthentication
  maxPageSize: string
  servesDatasets: string
}

export interface ToolDraft {
  id: string
  detail: DetailDraft
  icon: string
  urlTemplate: string
  recordUrlTemplate: string
  areaUrlTemplate: string
  standards: StandardName[]
  natures: Nature[]
  entities: string
}

const prefix = 'backoffice.catalog.validation'

function problem(name: string, values?: FormError['values']): FormError {
  return {
    key: `${prefix}.${name}` as MessageKey,
    ...(values ? { values } : {}),
  }
}

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const distributionIdPattern =
  /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*){1,2}$/
const positiveInteger = /^[1-9]\d{0,8}$/
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function lines(value: string) {
  return [
    ...new Set(
      value
        .split(/[\n,]/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ]
}

export function joinLines(values: string[] | undefined) {
  return (values ?? []).join('\n')
}

export function detailDraft(detail?: Detail): DetailDraft {
  const draft = {} as DetailDraft
  for (const lang of languageValues) {
    draft[lang] = {
      title: detail?.[lang]?.title ?? '',
      description: detail?.[lang]?.description ?? '',
    }
  }
  return draft
}

// A language counts as present once it has a title; hasLanguage must equal the keys of detail.
export function detailInput(draft: DetailDraft) {
  const detail = {} as Detail
  const hasLanguage: Language[] = []
  for (const lang of languageValues) {
    const title = draft[lang].title.trim()
    if (!title) continue
    const description = draft[lang].description.trim()
    detail[lang] = description ? { title, description } : { title }
    hasLanguage.push(lang)
  }
  return { detail, hasLanguage }
}

function optional<T extends Record<string, unknown>>(value: T) {
  const kept: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    if (item === '' || item === undefined) continue
    if (Array.isArray(item) && !item.length) continue
    if (
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      !Object.keys(item).length
    )
      continue
    kept[key] = item
  }
  return kept as Partial<T>
}

function isUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function checkUrl(
  errors: Errors,
  key: string,
  value: string,
  required = false,
) {
  if (!value.trim()) {
    if (required) errors[key] = problem('required')
    return
  }
  if (!isUrl(value.trim())) errors[key] = problem('httpUrl')
}

function checkDetail(errors: Errors, draft: DetailDraft) {
  if (!draft.en.title.trim())
    errors['detail.en.title'] = problem('englishTitle')
  for (const lang of languageValues) {
    const text = draft[lang]
    if (text.description.trim() && !text.title.trim())
      errors[`detail.${lang}.title`] = problem('descriptionNeedsTitle')
    if (text.title.length > 200)
      errors[`detail.${lang}.title`] = problem('maxLength', { max: 200 })
  }
}

export function datasetDraft(dataset?: Dataset): DatasetDraft {
  return {
    id: dataset?.id ?? '',
    aliases: joinLines(dataset?.aliases),
    detail: detailDraft(dataset?.detail),
    categories: [...(dataset?.categories ?? [])],
    tags: joinLines(dataset?.tags),
  }
}

export function datasetInput(draft: DatasetDraft): DatasetInput {
  return {
    ...detailInput(draft.detail),
    categories: draft.categories,
    ...optional({
      aliases: lines(draft.aliases),
      tags: lines(draft.tags),
    }),
  }
}

export function validateDataset(
  draft: DatasetDraft,
  creating: boolean,
): Errors {
  const errors: Errors = {}
  if (creating && !slugPattern.test(draft.id))
    errors.id = problem('slug', { example: 'parking-stations' })
  if (creating && draft.id === 'search')
    errors.id = problem('reservedId', { id: 'search' })
  checkDetail(errors, draft.detail)
  if (!draft.categories.length)
    errors.categories = problem('categoriesRequired')
  const badTags = lines(draft.tags).filter((tag) => !slugPattern.test(tag))
  if (badTags.length)
    errors.tags = problem('tagsNotSlugs', { tags: badTags.join(', ') })
  return errors
}

export function distributionDraft(
  distribution?: Distribution,
  datasetId = '',
): DistributionDraft {
  return {
    id: distribution?.id ?? (datasetId ? `${datasetId}.` : ''),
    datasetId: distribution?.datasetId ?? datasetId,
    detail: detailDraft(distribution?.detail),
    providers: distribution?.providers.map(providerDraft) ?? [providerDraft()],
    standardName: distribution?.standard.name ?? 'opendatahub-timeseries',
    standardVersion: distribution?.standard.version ?? '',
    standardEntity: distribution?.standard.entity ?? '',
    mediaType: distribution?.mediaType ?? 'application/json',
    nature: distribution?.nature ?? 'static',
    lifecycle: distribution?.lifecycle ?? 'beta',
    accessURL: distribution?.accessURL ?? '',
    accessService: distribution?.accessService ?? '',
  }
}

export function refDraft(ref?: ProviderRef): RefDraft {
  return ref?.id
    ? { name: ref.name ?? '', id: ref.id }
    : { name: ref?.name ?? '' }
}

/** The id and name of a registered provider, as the picker lists it. */
export type RegistryEntry = Pick<Provider, 'id' | 'name'>

const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase()

/** The registered providers called by this text, case and outer spaces aside. */
export function registeredNamed(text: string, registry: RegistryEntry[]) {
  return text.trim()
    ? registry.filter((entry) => sameName(entry.name, text))
    : []
}

/** What picking a provider writes into the field: its name, followed by its id when another provider has the same name. */
export function pickerValue(entry: RegistryEntry, registry: RegistryEntry[]) {
  return registeredNamed(entry.name, registry).length > 1
    ? `${entry.name} (${entry.id})`
    : entry.name
}

/**
 * The text a person typed, linked to the registered provider it names: its name when no other
 * provider has it, or its name with the id after it as the picker writes it. Any other text, a name
 * several providers share included, stays unlinked; validation asks to pick one of those.
 */
export function matchRef(text: string, registry: RegistryEntry[]): RefDraft {
  const match = text.trim()
    ? registry.find((entry) => sameName(pickerValue(entry, registry), text))
    : undefined
  return match ? { name: text, id: match.id } : { name: text }
}

/** A registered provider is written by id alone; the catalog ignores a name next to it. */
function refInput(draft: RefDraft): ProviderRef | undefined {
  if (draft.id) return { id: draft.id }
  const name = draft.name.trim()
  return name ? { name } : undefined
}

// Free-text names are told apart as the registry tells names apart, case and outer spaces aside.
const refKey = (draft: RefDraft) =>
  draft.id ? `id:${draft.id}` : `name:${draft.name.trim().toLowerCase()}`

export function providerDraft(entry?: DistributionProvider): ProviderDraft {
  return {
    provider: refDraft(entry?.provider),
    technicalProvider: refDraft(entry?.technicalProvider),
    license: entry?.license ?? '',
    closed: entry?.closed ?? false,
    accessRequest: entry?.accessRequest ?? '',
  }
}

export function providerInput(draft: ProviderDraft): DistributionProvider {
  const provider = refInput(draft.provider)
  const technicalProvider = refInput(draft.technicalProvider)
  return {
    ...(provider ? { provider } : {}),
    ...(technicalProvider ? { technicalProvider } : {}),
    closed: draft.closed,
    ...optional({
      license: draft.license.trim(),
      accessRequest: draft.accessRequest.trim(),
    }),
  }
}

function isAccessRequest(value: string) {
  if (!/^(https:\/\/|mailto:)/.test(value)) return false
  try {
    const url = new URL(value)
    if (url.protocol === 'https:') return Boolean(url.host)
    return url.protocol === 'mailto:' && emailPattern.test(url.pathname)
  } catch {
    return false
  }
}

/** What is wrong with a provider or technical provider field: a free-text name too long, or one several registered providers share. */
function refProblem(draft: RefDraft, registry: RegistryEntry[]) {
  if (draft.id) return undefined
  const name = draft.name.trim()
  if (name.length > 200) return problem('maxLength', { max: 200 })
  if (registeredNamed(name, registry).length > 1)
    return problem('providerAmbiguous')
  return undefined
}

/**
 * The entries are checked against the registry, so they are not checked before it is loaded: a name
 * could not be told from a registered one.
 */
function checkProviders(
  errors: Errors,
  providers: ProviderDraft[],
  registry: RegistryEntry[] | undefined,
) {
  if (!providers.length) errors.providers = problem('providersRequired')
  if (!registry) {
    errors.providers = problem('registryUnavailable')
    return
  }
  const seen = new Set<string>()
  providers.forEach((entry, index) => {
    const key = refKey(entry.provider)
    // An entry that names no provider carries only its terms.
    const named = Boolean(entry.provider.id || entry.provider.name.trim())
    const providerProblem =
      named && seen.has(key)
        ? problem('providerDuplicate')
        : refProblem(entry.provider, registry)
    if (providerProblem) errors[`providers.${index}.provider`] = providerProblem
    if (named) seen.add(key)
    const technicalProblem = refProblem(entry.technicalProvider, registry)
    if (technicalProblem)
      errors[`providers.${index}.technicalProvider`] = technicalProblem
    const request = entry.accessRequest.trim()
    if (request && !isAccessRequest(request))
      errors[`providers.${index}.accessRequest`] = problem('accessRequest')
  })
}

export function distributionInput(draft: DistributionDraft): DistributionInput {
  return {
    datasetId: draft.datasetId.trim(),
    ...detailInput(draft.detail),
    providers: draft.providers.map(providerInput),
    standard: {
      name: draft.standardName,
      ...optional({
        version: draft.standardVersion.trim(),
        entity: draft.standardEntity.trim(),
      }),
    },
    mediaType: draft.mediaType.trim(),
    nature: draft.nature,
    lifecycle: draft.lifecycle,
    accessURL: draft.accessURL.trim(),
    ...optional({ accessService: draft.accessService }),
  }
}

export function validateDistribution(
  draft: DistributionDraft,
  creating: boolean,
  registry: RegistryEntry[] | undefined,
): Errors {
  const errors: Errors = {}
  const datasetId = draft.datasetId.trim()
  if (!slugPattern.test(datasetId))
    errors.datasetId = problem('datasetRequired')
  if (creating) {
    if (!distributionIdPattern.test(draft.id))
      errors.id = problem('distributionId', {
        example: 'parking-stations.inventory',
      })
    else if (!draft.id.startsWith(`${datasetId}.`))
      errors.id = problem('idPrefix', { prefix: `${datasetId}.` })
  }
  checkDetail(errors, draft.detail)
  checkProviders(errors, draft.providers, registry)
  if (!draft.mediaType.trim()) errors.mediaType = problem('required')
  checkUrl(errors, 'accessURL', draft.accessURL, true)
  return errors
}

export function registryDraft(provider?: Provider): RegistryDraft {
  const description = {} as RegistryDraft['description']
  for (const lang of languageValues)
    description[lang] = provider?.description?.[lang] ?? ''
  return {
    id: provider?.id ?? '',
    name: provider?.name ?? '',
    description,
    profile: provider?.profile ?? '',
    website: provider?.website ?? '',
    email: provider?.email ?? '',
  }
}

export function registryInput(draft: RegistryDraft): ProviderInput {
  const texts = Object.fromEntries(
    languageValues
      .map((lang) => [lang, draft.description[lang].trim()] as const)
      .filter(([, text]) => text),
  ) as ProviderInput['description']
  return {
    name: draft.name.trim(),
    ...optional({
      description: texts,
      profile: draft.profile.trim(),
      website: draft.website.trim(),
      email: draft.email.trim(),
    }),
  }
}

/** Another registered provider with the name of this draft, which a picker would then have to tell apart by id. */
export function sameNamedProvider(
  draft: RegistryDraft,
  registry: RegistryEntry[],
) {
  return registeredNamed(draft.name, registry).find(
    (entry) => entry.id !== draft.id,
  )
}

/**
 * A new provider is checked against the registry so it cannot replace a registered one: the catalog's
 * write creates or replaces, so a taken id would be overwritten. It is not saved before the registry
 * is loaded.
 */
export function validateRegistry(
  draft: RegistryDraft,
  creating: boolean,
  registry: RegistryEntry[] | undefined,
): Errors {
  const errors: Errors = {}
  if (creating && !slugPattern.test(draft.id))
    errors.id = problem('providerId', { example: 'municipality-of-bolzano' })
  else if (draft.id.length > 100) errors.id = problem('maxLength', { max: 100 })
  else if (creating && !registry) errors.id = problem('registryUnavailable')
  else if (creating && registry?.some((entry) => entry.id === draft.id))
    errors.id = problem('providerIdTaken')
  const name = draft.name.trim()
  if (!name) errors.name = problem('required')
  else if (name.length > 200) errors.name = problem('maxLength', { max: 200 })
  const written = languageValues.some((lang) => draft.description[lang].trim())
  if (written && !draft.description.en.trim())
    errors['description.en'] = problem('englishDescription')
  if (draft.profile.length > 50000)
    errors.profile = problem('maxLength', { max: 50000 })
  const website = draft.website.trim()
  if (website && !isHttpsUrl(website)) errors.website = problem('httpsUrl')
  const email = draft.email.trim()
  if (email && !emailPattern.test(email)) errors.email = problem('email')
  return errors
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

export function dataServiceDraft(service?: DataService): DataServiceDraft {
  return {
    id: service?.id ?? '',
    detail: detailDraft(service?.detail),
    endpointURL: service?.endpointURL ?? '',
    endpointDescription: service?.endpointDescription ?? '',
    documentation: service?.documentation ?? '',
    authentication: service?.authentication ?? 'none',
    maxPageSize:
      service?.maxPageSize === undefined ? '' : String(service.maxPageSize),
    servesDatasets: joinLines(service?.servesDatasets),
  }
}

export function dataServiceInput(draft: DataServiceDraft): DataServiceInput {
  return {
    ...detailInput(draft.detail),
    endpointURL: draft.endpointURL.trim(),
    authentication: draft.authentication,
    servesDatasets: lines(draft.servesDatasets),
    ...optional({
      endpointDescription: draft.endpointDescription.trim(),
      documentation: draft.documentation.trim(),
    }),
    ...(draft.maxPageSize.trim()
      ? { maxPageSize: Number(draft.maxPageSize.trim()) }
      : {}),
  }
}

export function validateDataService(
  draft: DataServiceDraft,
  creating: boolean,
): Errors {
  const errors: Errors = {}
  if (creating && !slugPattern.test(draft.id))
    errors.id = problem('slug', { example: 'opendatahub-timeseries-api' })
  checkDetail(errors, draft.detail)
  checkUrl(errors, 'endpointURL', draft.endpointURL, true)
  checkUrl(errors, 'endpointDescription', draft.endpointDescription)
  checkUrl(errors, 'documentation', draft.documentation)
  if (
    draft.maxPageSize.trim() &&
    !positiveInteger.test(draft.maxPageSize.trim())
  )
    errors.maxPageSize = problem('positiveInteger')
  const badIds = lines(draft.servesDatasets).filter(
    (id) => !slugPattern.test(id),
  )
  if (badIds.length)
    errors.servesDatasets = problem('notDatasetIds', { ids: badIds.join(', ') })
  return errors
}

export function toolDraft(tool?: Tool): ToolDraft {
  return {
    id: tool?.id ?? '',
    detail: detailDraft(tool?.detail),
    icon: tool?.icon ?? '',
    urlTemplate: tool?.urlTemplate ?? '',
    recordUrlTemplate: tool?.recordUrlTemplate ?? '',
    areaUrlTemplate: tool?.areaUrlTemplate ?? '',
    standards: [...(tool?.appliesTo.standards ?? [])],
    natures: [...(tool?.appliesTo.natures ?? [])],
    entities: joinLines(tool?.appliesTo.entities),
  }
}

export function toolInput(draft: ToolDraft): ToolInput {
  const recordUrlTemplate = draft.recordUrlTemplate.trim()
  const areaUrlTemplate = draft.areaUrlTemplate.trim()
  const entities = lines(draft.entities)
  return {
    ...detailInput(draft.detail),
    icon: draft.icon.trim(),
    urlTemplate: draft.urlTemplate.trim(),
    ...(recordUrlTemplate ? { recordUrlTemplate } : {}),
    ...(areaUrlTemplate ? { areaUrlTemplate } : {}),
    appliesTo: {
      standards: draft.standards,
      natures: draft.natures,
      ...(entities.length ? { entities } : {}),
    },
  }
}

function checkTemplate(
  errors: Errors,
  key: string,
  template: string,
  options: { pattern: RegExp; required?: string[]; placeholders: string },
) {
  if (!template) return
  const filled = template.replace(options.pattern, 'x')
  if (
    options.required &&
    !options.required.some((name) => template.includes(name))
  )
    errors[key] =
      options.required.length > 1
        ? problem('templateNeedsEither', {
            first: options.required[0]!,
            second: options.required[1]!,
          })
        : problem('templateNeeds', { placeholder: options.required[0]! })
  else if (/[{}]/.test(filled))
    errors[key] = problem('templatePlaceholders', {
      placeholders: options.placeholders,
    })
  else if (!isUrl(filled)) errors[key] = problem('templateUrl')
}

export function validateTool(draft: ToolDraft, creating: boolean): Errors {
  const errors: Errors = {}
  if (creating && !slugPattern.test(draft.id))
    errors.id = problem('slug', { example: 'databrowser' })
  if (draft.id.length > 64) errors.id = problem('maxLength', { max: 64 })
  checkDetail(errors, draft.detail)
  checkUrl(errors, 'icon', draft.icon, true)
  const template = draft.urlTemplate.trim()
  if (!template) errors.urlTemplate = problem('required')
  else
    checkTemplate(errors, 'urlTemplate', template, {
      pattern: toolPlaceholders,
      placeholders: '{distributionId}, {datasetId}, {accessURL}, {accessPath}',
    })
  checkTemplate(errors, 'recordUrlTemplate', draft.recordUrlTemplate.trim(), {
    pattern: recordPlaceholders,
    required: ['{recordId}'],
    placeholders: '{distributionId}, {datasetId}, {recordId}',
  })
  checkTemplate(errors, 'areaUrlTemplate', draft.areaUrlTemplate.trim(), {
    pattern: areaPlaceholders,
    required: ['{bbox}', '{shape}'],
    placeholders: '{distributionId}, {datasetId}, {bbox}, {shape}',
  })
  if (lines(draft.entities).some((entity) => entity.length > 128))
    errors.entities = problem('maxLength', { max: 128 })
  return errors
}
