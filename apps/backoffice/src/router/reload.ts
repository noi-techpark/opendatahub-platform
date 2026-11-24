// A browser keeps a failed dynamic import as failed, so the only way to load the file again is to
// load the page again. Once per path and tab: a file that is really gone must not loop.
const reloadedKey = 'opendatahub-backoffice-reloaded'

export function reloadOnce(path: string): boolean {
  try {
    const done = new Set<string>(
      JSON.parse(sessionStorage.getItem(reloadedKey) ?? '[]'),
    )
    if (done.has(path)) return false
    done.add(path)
    sessionStorage.setItem(reloadedKey, JSON.stringify([...done]))
    return true
  } catch {
    return false
  }
}
