/**
 * The query string of a search request. The contract's lists repeat their name
 * (`category=a&category=b`), except `bbox`, which is one comma-separated value
 * (`style: form, explode: false`) that the generated client would repeat.
 */
export function searchQuerySerializer(query: Record<string, unknown>): string {
  const params = new URLSearchParams()
  for (const [name, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue
    if (name === 'bbox' && Array.isArray(value)) {
      params.set(name, value.join(','))
    } else if (Array.isArray(value)) {
      for (const item of value) params.append(name, String(item))
    } else {
      params.set(name, String(value))
    }
  }
  return params.toString()
}
