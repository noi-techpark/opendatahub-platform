import type { CatalogPaths, CatalogSchemas } from '@opendatahub/api'

export type Area = CatalogSchemas['Area']
export type Category = CatalogSchemas['Category']
export type DataService = CatalogSchemas['DataService']
export type DataServiceSummary = CatalogSchemas['DataServiceSummary']
export type Dataset = CatalogSchemas['Dataset']
export type DatasetLifecycle = CatalogSchemas['DatasetLifecycle']
export type DatasetPage = CatalogSchemas['DatasetPage']
export type DatasetSummary = CatalogSchemas['DatasetSummary']
export type DateRange = CatalogSchemas['DateRange']
export type Detail = CatalogSchemas['Detail']
export type Distribution = CatalogSchemas['Distribution']
export type DistributionSchema = CatalogSchemas['DistributionSchema']
export type DistributionSummary = CatalogSchemas['DistributionSummary']
export type Facets = CatalogSchemas['Facets']
export type Fact = CatalogSchemas['Fact']
export type FactValue = CatalogSchemas['FactValue']
export type Health = CatalogSchemas['Health']
export type Language = CatalogSchemas['Language']
export type Lifecycle = CatalogSchemas['Lifecycle']
export type LocalizedLabel = CatalogSchemas['LocalizedLabel']
export type Nature = CatalogSchemas['Nature']
export type Part = CatalogSchemas['Part']
export type PartPage = CatalogSchemas['PartPage']
export type Preview = CatalogSchemas['Preview']
export type Provider = CatalogSchemas['Provider']
export type PublicProbe = CatalogSchemas['PublicProbe']
export type SchemaField = CatalogSchemas['SchemaField']
export type SearchRequest = Omit<
  NonNullable<CatalogPaths['/v1/datasets']['get']['parameters']['query']>,
  'pagenumber' | 'pagesize'
>
export type FacetsRequest = Omit<SearchRequest, 'sort' | 'lang'>
export type SearchSort = CatalogSchemas['SearchSort']
export type StandardName = CatalogSchemas['StandardName']
export type Temporal = CatalogSchemas['Temporal']
export type TimeseriesObservation = CatalogSchemas['TimeseriesObservation']
export type Tool = CatalogSchemas['Tool']
