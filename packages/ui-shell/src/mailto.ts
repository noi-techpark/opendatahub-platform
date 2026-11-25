/** A mailto link to `address` with the subject filled in, encoded so it cannot add a header. */
export function mailtoHref(address: string, subject: string): string {
  return `mailto:${address}?subject=${encodeURIComponent(subject)}`
}
