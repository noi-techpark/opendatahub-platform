import type { FormError } from './forms.ts'

type Translate = (
  key: FormError['key'],
  values?: Record<string, unknown>,
) => string

/** A validation problem as text: a keyed one is translated, a plain string is already text. */
export function errorMessage(
  error: FormError | string | undefined,
  t: Translate,
): string | undefined {
  if (!error) return undefined
  return typeof error === 'string' ? error : t(error.key, error.values)
}
