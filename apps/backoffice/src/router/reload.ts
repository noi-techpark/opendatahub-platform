// A browser keeps a failed dynamic import as failed, so the only way to load the file again is to
// load the page again. Once per path and tab: a file that is really gone must not loop, and a
// path that loaded since is forgotten, so a later failure of it (a deploy replacing the files)
// recovers again.
const reloadedKey = 'opendatahub-backoffice-reloaded'

function read(): Set<string> {
  try {
    return new Set<string>(
      JSON.parse(sessionStorage.getItem(reloadedKey) ?? '[]'),
    )
  } catch {
    return new Set()
  }
}

function write(paths: Set<string>): void {
  try {
    sessionStorage.setItem(reloadedKey, JSON.stringify([...paths]))
  } catch {
    // Without storage a failed file is reported, not retried.
  }
}

export function reloadOnce(path: string): boolean {
  const done = read()
  if (done.has(path)) return false
  done.add(path)
  write(done)
  return true
}

export function forgetReload(path: string): void {
  const done = read()
  if (done.delete(path)) write(done)
}
