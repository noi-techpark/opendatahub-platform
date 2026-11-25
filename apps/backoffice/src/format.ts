/** A content hash cut for display; the `sha256:` prefix is dropped. */
export function shortHash(value: string | undefined, length = 12) {
  if (!value) return ''
  const hash = value.replace(/^sha256:/, '')
  return hash.length > length ? `${hash.slice(0, length)}…` : hash
}
