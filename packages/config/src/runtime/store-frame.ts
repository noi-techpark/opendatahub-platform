import { storeId } from './schema/store-ids.ts'

const wildcard = '://*.'

/**
 * Whether the widget host gives every store component an origin of its own (docs/adr/0001): its
 * address is `<scheme>://*.<base host>/widget-host`, and a component's frame loads from
 * `<uuid>.<base host>`. Only then may the frame keep its origin (`allow-same-origin`), since no
 * other component shares it.
 */
export function hasComponentOrigins(hostUrl: string): boolean {
  return hostUrl.includes(wildcard)
}

/**
 * The host page that runs one store component: on the component's own subdomain, its uuid as the
 * DNS label, when the host gives each component an origin; the shared page otherwise.
 */
export function storeFrameUrl(hostUrl: string, componentId: string): string {
  if (!hasComponentOrigins(hostUrl)) return hostUrl
  if (!storeId.test(componentId)) {
    throw new Error(
      `${JSON.stringify(componentId)} is not the uuid of a store component.`,
    )
  }
  return hostUrl.replace(wildcard, `://${componentId.toLowerCase()}.`)
}
