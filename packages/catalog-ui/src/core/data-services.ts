import type { DataService, DataServiceSummary } from './types.ts'

/** A data service read on its own as the summary a collection embeds, which is what the pages use. */
export function summaryOf(service: DataService): DataServiceSummary {
  const { detail } = service
  return {
    id: service.id,
    title: {
      en: detail.en.title,
      ...(detail.it ? { it: detail.it.title } : {}),
      ...(detail.de ? { de: detail.de.title } : {}),
    },
    endpointURL: service.endpointURL,
    authentication: service.authentication,
    ...(service.endpointDescription
      ? { endpointDescription: service.endpointDescription }
      : {}),
    ...(service.documentation ? { documentation: service.documentation } : {}),
    ...(service.maxPageSize === undefined
      ? {}
      : { maxPageSize: service.maxPageSize }),
  }
}
