// Generates src/generated/<contract>.ts from contracts/<contract>.openapi.yaml.
// `--check` generates into a temporary directory and fails when the committed files differ.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
// The pinned binary of this package: a missing install fails here instead of fetching a package.
const generator = join(root, 'node_modules/.bin/openapi-typescript')
const contracts = ['catalog', 'orchestrator']
const check = process.argv.includes('--check')
const out = check
  ? mkdtempSync(join(tmpdir(), 'opendatahub-api-gen-'))
  : join(root, 'src/generated')

function generate(name) {
  execFileSync(
    generator,
    [
      join(root, `contracts/${name}.openapi.yaml`),
      '-o',
      join(out, `${name}.ts`),
      '--enum-values',
    ],
    { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] },
  )
}

try {
  contracts.forEach(generate)
  if (check) {
    const stale = contracts.filter(
      (name) =>
        readFileSync(join(out, `${name}.ts`), 'utf8') !==
        readFileSync(join(root, `src/generated/${name}.ts`), 'utf8'),
    )
    if (stale.length > 0) {
      console.error(
        `src/generated is out of date for: ${stale.join(', ')}. Run pnpm gen.`,
      )
      process.exitCode = 1
    }
  }
} finally {
  if (check) rmSync(out, { recursive: true })
}
