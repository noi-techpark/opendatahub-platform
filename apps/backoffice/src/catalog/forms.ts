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
  Lifecycle,
  Nature,
  Provider,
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

export interface ProviderDraft {
  name: string
  technicalProvider: string
  license: string
  closed: boolean
  accessRequest: string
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

export function providerDraft(provider?: Provider): ProviderDraft {
  return {
    name: provider?.name ?? '',
    technicalProvider: provider?.technicalProvider ?? '',
    license: provider?.license ?? '',
    closed: provider?.closed ?? false,
    accessRequest: provider?.accessRequest ?? '',
  }
}

export function providerInput(draft: ProviderDraft): Provider {
  return {
    name: draft.name.trim(),
    closed: draft.closed,
    ...optional({
      technicalProvider: draft.technicalProvider.trim(),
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

function checkProviders(errors: Errors, providers: ProviderDraft[]) {
  if (!providers.length) errors.providers = problem('providersRequired')
  const seen = new Set<string>()
  providers.forEach((provider, index) => {
    const name = provider.name.trim()
    if (!name) errors[`providers.${index}.name`] = problem('required')
    else if (seen.has(name))
      errors[`providers.${index}.name`] = problem('providerDuplicate')
    else if (name.length > 200)
      errors[`providers.${index}.name`] = problem('maxLength', { max: 200 })
    seen.add(name)
    const request = provider.accessRequest.trim()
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
  checkProviders(errors, draft.providers)
  if (!draft.mediaType.trim()) errors.mediaType = problem('required')
  checkUrl(errors, 'accessURL', draft.accessURL, true)
  return errors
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
