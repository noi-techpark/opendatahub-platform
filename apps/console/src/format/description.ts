/** The text of a tool in the language shown, else in English, else none. */
export function descriptionOf(
  description: Record<string, string>,
  locale: string,
): string | undefined {
  return description[locale] || description.en || undefined
}
