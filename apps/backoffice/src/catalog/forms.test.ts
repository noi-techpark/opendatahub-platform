import { describe, expect, it } from 'vitest'
import type { DataService, Dataset, Distribution, Tool } from '../api/types.ts'
import { catalogExamples } from '../../test/mocks/contract-examples.ts'
import {
  dataServiceDraft,
  dataServiceInput,
  datasetDraft,
  datasetInput,
  detailInput,
  distributionDraft,
  distributionInput,
  lines,
  providerDraft,
  toolDraft,
  toolInput,
  validateDataService,
  validateDataset,
  validateDistribution,
  validateTool,
} from './forms.ts'

const dataset = catalogExamples.getDataset as Dataset
const distribution = catalogExamples.getDistribution as Distribution
const service = catalogExamples.getDataService as DataService
const tool = catalogExamples.listTools.items[0] as Tool

describe('form helpers', () => {
  it('splits lists on lines and commas without duplicates', () => {
    expect(lines(' a\nb, c\n\na ')).toEqual(['a', 'b', 'c'])
  })

  it('derives hasLanguage from the languages that have a title', () => {
    const draft = datasetDraft().detail
    draft.en.title = ' Parking '
    draft.de.title = 'Parken'
    draft.de.description = ' Text '
    expect(detailInput(draft)).toEqual({
      detail: {
        en: { title: 'Parking' },
        de: { title: 'Parken', description: 'Text' },
      },
      hasLanguage: ['en', 'de'],
    })
  })
})

describe('dataset form', () => {
  it('round-trips the owned fields of a stored dataset', () => {
    const input = datasetInput(datasetDraft(dataset))
    expect(input.detail).toEqual(dataset.detail)
    expect(input.hasLanguage).toEqual(['en', 'it', 'de'])
    expect(input.aliases).toEqual(dataset.aliases)
    expect(input.categories).toEqual(['mobility'])
    expect(input.tags).toEqual(dataset.tags)
    expect(input).not.toHaveProperty('owners')
  })

  it('leaves out empty optional fields', () => {
    const draft = datasetDraft()
    draft.id = 'new-dataset'
    draft.detail.en.title = 'New'
    draft.categories = ['tourism']
    expect(datasetInput(draft)).toEqual({
      detail: { en: { title: 'New' } },
      hasLanguage: ['en'],
      categories: ['tourism'],
    })
    expect(validateDataset(draft, true)).toEqual({})
  })

  it('requires at least one category and keeps several', () => {
    const draft = datasetDraft()
    draft.id = 'new-dataset'
    draft.detail.en.title = 'New'
    expect(validateDataset(draft, true).categories?.key).toBe(
      'backoffice.catalog.validation.categoriesRequired',
    )
    draft.categories = ['tourism', 'environment']
    expect(validateDataset(draft, true)).toEqual({})
    expect(datasetInput(draft).categories).toEqual(['tourism', 'environment'])
  })

  it('reports invalid ids and slugs', () => {
    const draft = datasetDraft()
    draft.id = 'Not A Slug'
    draft.tags = 'tourism\nBad Tag'
    draft.detail.it.description = 'senza titolo'
    const errors = validateDataset(draft, true)
    expect(Object.keys(errors).sort()).toEqual(
      ['id', 'categories', 'detail.en.title', 'detail.it.title', 'tags'].sort(),
    )
    const reserved = { ...datasetDraft(dataset), id: 'search' }
    expect(validateDataset(reserved, true).id?.key).toBe(
      'backoffice.catalog.validation.reservedId',
    )
    expect(validateDataset(reserved, false).id).toBeUndefined()
  })
})

describe('distribution form', () => {
  it('round-trips the owned fields without derived ones', () => {
    const input = distributionInput(distributionDraft(distribution))
    expect(input).toMatchObject({
      datasetId: 'parking-stations',
      providers: distribution.providers,
      standard: distribution.standard,
      accessURL: distribution.accessURL,
      accessService: 'opendatahub-timeseries-api',
    })
    expect(input).not.toHaveProperty('enhancement')
    expect(input).not.toHaveProperty('downloadURL')
  })

  it('prefills the id with the dataset and checks the prefix', () => {
    const draft = distributionDraft(undefined, 'parking-stations')
    expect(draft.id).toBe('parking-stations.')
    draft.id = 'e-charging.alperia'
    draft.detail.en.title = 'Alperia'
    draft.providers[0]!.name = 'Alperia'
    draft.accessURL = 'https://x.example'
    expect(validateDistribution(draft, true).id).toEqual({
      key: 'backoffice.catalog.validation.idPrefix',
      values: { prefix: 'parking-stations.' },
    })
    draft.id = 'parking-stations.alperia.latest'
    expect(validateDistribution(draft, true)).toEqual({})
    draft.accessURL = ''
    expect(validateDistribution(draft, true).accessURL?.key).toBe(
      'backoffice.catalog.validation.required',
    )
  })
})

describe('distribution providers', () => {
  function draftWith(...names: string[]) {
    const draft = distributionDraft(distribution)
    draft.providers = names.map((name) =>
      providerDraft({ name, closed: false }),
    )
    return draft
  }

  it('needs at least one provider with unique names', () => {
    expect(validateDistribution(draftWith(), false).providers?.key).toBe(
      'backoffice.catalog.validation.providersRequired',
    )
    const errors = validateDistribution(
      draftWith('Bolzano', '', ' Bolzano '),
      false,
    )
    expect(errors['providers.1.name']?.key).toBe(
      'backoffice.catalog.validation.required',
    )
    expect(errors['providers.2.name']?.key).toBe(
      'backoffice.catalog.validation.providerDuplicate',
    )
    expect(errors['providers.0.name']).toBeUndefined()
  })

  it('accepts only https and mailto access requests', () => {
    const draft = draftWith('A', 'B', 'C', 'D', 'E')
    draft.providers[0]!.accessRequest = 'https://geo.example/request'
    draft.providers[1]!.accessRequest = 'mailto:help@opendatahub.com'
    draft.providers[2]!.accessRequest = 'http://geo.example/request'
    draft.providers[3]!.accessRequest = 'mailto:not-an-address'
    draft.providers[4]!.accessRequest = 'help@opendatahub.com'
    const errors = validateDistribution(draft, false)
    expect(
      Object.keys(errors).filter((key) => key.endsWith('accessRequest')),
    ).toEqual([
      'providers.2.accessRequest',
      'providers.3.accessRequest',
      'providers.4.accessRequest',
    ])
  })

  it('writes providers in list order, trimmed, without empty optionals', () => {
    const draft = draftWith('Merano', 'Bolzano')
    draft.providers[1]!.closed = true
    draft.providers[1]!.accessRequest = ' mailto:help@opendatahub.com '
    draft.providers[0]!.license = ' CC0-1.0 '
    expect(distributionInput(draft).providers).toEqual([
      { name: 'Merano', closed: false, license: 'CC0-1.0' },
      {
        name: 'Bolzano',
        closed: true,
        accessRequest: 'mailto:help@opendatahub.com',
      },
    ])
  })

  it('starts a new distribution with one empty provider', () => {
    expect(distributionDraft().providers).toEqual([providerDraft()])
  })
})

describe('data service form', () => {
  it('round-trips and validates', () => {
    const input = dataServiceInput(dataServiceDraft(service))
    expect(input).toEqual({
      detail: service.detail,
      hasLanguage: service.hasLanguage,
      endpointURL: service.endpointURL,
      endpointDescription: service.endpointDescription,
      authentication: service.authentication,
      documentation: service.documentation,
      maxPageSize: service.maxPageSize,
      servesDatasets: service.servesDatasets,
    })
    const draft = dataServiceDraft()
    draft.id = 'api'
    draft.detail.en.title = 'API'
    draft.endpointURL = 'not a url'
    draft.servesDatasets = 'Bad Id'
    expect(Object.keys(validateDataService(draft, true)).sort()).toEqual([
      'endpointURL',
      'servesDatasets',
    ])
  })
})

describe('data service access fields', () => {
  it('start as none, with no documentation and no page size', () => {
    const draft = dataServiceDraft()
    expect(draft).toMatchObject({
      authentication: 'none',
      documentation: '',
      maxPageSize: '',
    })
    draft.endpointURL = 'https://api.example'
    const input = dataServiceInput(draft)
    expect(input.authentication).toBe('none')
    expect(input).not.toHaveProperty('documentation')
    expect(input).not.toHaveProperty('maxPageSize')
  })

  it('read a service that has none of them as none', () => {
    const bare = {
      ...service,
      authentication: undefined,
      documentation: undefined,
      maxPageSize: undefined,
    }
    expect(dataServiceDraft(bare as unknown as DataService)).toMatchObject({
      authentication: 'none',
      documentation: '',
      maxPageSize: '',
    })
  })

  it('send the page size as a number and trim the documentation', () => {
    const draft = dataServiceDraft(service)
    draft.maxPageSize = ' 50 '
    draft.documentation = ' https://docs.example/api '
    expect(dataServiceInput(draft)).toMatchObject({
      maxPageSize: 50,
      documentation: 'https://docs.example/api',
    })
  })

  it.each(['0', '-1', '1.5', 'many', '1e3', '12345678901'])(
    'refuse a page size of %s',
    (maxPageSize) => {
      const draft = dataServiceDraft(service)
      draft.maxPageSize = maxPageSize
      expect(Object.keys(validateDataService(draft, false))).toEqual([
        'maxPageSize',
      ])
    },
  )

  it('accept a whole page size, or none, and refuse a documentation that is not a web address', () => {
    const draft = dataServiceDraft(service)
    for (const size of ['1', '500', '']) {
      draft.maxPageSize = size
      expect(validateDataService(draft, false)).toEqual({})
    }
    draft.documentation = 'ftp://docs.example'
    expect(Object.keys(validateDataService(draft, false))).toEqual([
      'documentation',
    ])
  })
})

describe('tool form', () => {
  it('round-trips and accepts only the five placeholders', () => {
    expect(toolInput(toolDraft(tool))).toEqual({
      detail: tool.detail,
      hasLanguage: tool.hasLanguage,
      icon: tool.icon,
      urlTemplate: tool.urlTemplate,
      recordUrlTemplate: tool.recordUrlTemplate,
      areaUrlTemplate: tool.areaUrlTemplate,
      appliesTo: tool.appliesTo,
    })
    const draft = toolDraft(tool)
    expect(validateTool(draft, false)).toEqual({})
    draft.urlTemplate = 'https://x.example/?id={recordId}'
    expect(validateTool(draft, false).urlTemplate?.key).toBe(
      'backoffice.catalog.validation.templatePlaceholders',
    )
    draft.urlTemplate = '{accessURL}'
    expect(validateTool(draft, false).urlTemplate?.key).toBe(
      'backoffice.catalog.validation.templateUrl',
    )
  })

  it('round-trips entities one per line and omits an empty list', () => {
    const analytics: Tool = {
      ...tool,
      appliesTo: {
        standards: ['opendatahub-timeseries'],
        natures: [],
        entities: ['ParkingStation', 'Trafficstation'],
      },
    }
    const draft = toolDraft(analytics)
    expect(draft.entities).toBe('ParkingStation\nTrafficstation')
    expect(toolInput(draft).appliesTo).toEqual(analytics.appliesTo)
    draft.entities = ' \n'
    expect(toolInput(draft).appliesTo).not.toHaveProperty('entities')
    draft.entities = 'x'.repeat(129)
    expect(validateTool(draft, false).entities).toMatchObject({
      key: 'backoffice.catalog.validation.maxLength',
      values: { max: 128 },
    })
  })

  it('accepts a record template with recordId and omits it when empty', () => {
    const draft = toolDraft(tool)
    expect(validateTool(draft, false)).toEqual({})
    draft.recordUrlTemplate = 'https://x.example/{distributionId}'
    expect(validateTool(draft, false).recordUrlTemplate).toMatchObject({
      key: 'backoffice.catalog.validation.templateNeeds',
      values: { placeholder: '{recordId}' },
    })
    draft.recordUrlTemplate = 'https://x.example/{accessPath}/{recordId}'
    expect(validateTool(draft, false).recordUrlTemplate?.key).toBe(
      'backoffice.catalog.validation.templatePlaceholders',
    )
    draft.recordUrlTemplate = '{recordId}'
    expect(validateTool(draft, false).recordUrlTemplate?.key).toBe(
      'backoffice.catalog.validation.templateUrl',
    )
    draft.recordUrlTemplate = ''
    expect(validateTool(draft, false)).toEqual({})
    expect(toolInput(draft)).not.toHaveProperty('recordUrlTemplate')
  })

  it('accepts an area template with bbox and omits it when empty', () => {
    const draft = toolDraft(tool)
    draft.areaUrlTemplate = 'https://x.example/{distributionId}'
    expect(validateTool(draft, false).areaUrlTemplate).toEqual({
      key: 'backoffice.catalog.validation.templateNeedsEither',
      values: { first: '{bbox}', second: '{shape}' },
    })
    draft.areaUrlTemplate = 'https://x.example/{recordId}?bbox={bbox}'
    expect(validateTool(draft, false).areaUrlTemplate?.key).toBe(
      'backoffice.catalog.validation.templatePlaceholders',
    )
    draft.areaUrlTemplate = 'https://x.example/{distributionId}?bbox={bbox}'
    expect(validateTool(draft, false)).toEqual({})
    draft.areaUrlTemplate = 'https://x.example/{distributionId}?polygon={shape}'
    expect(validateTool(draft, false)).toEqual({})
    draft.areaUrlTemplate = ''
    expect(toolInput(draft)).not.toHaveProperty('areaUrlTemplate')
  })
})
