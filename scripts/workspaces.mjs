// `npm run <script> --workspaces` fails when the workspace globs match nothing,
// which is the state of the repository until the first app or package exists.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'

const script = process.argv[2]
const roots = ['packages', 'apps']

const workspaces = roots.flatMap((root) =>
  existsSync(root)
    ? readdirSync(root, { withFileTypes: true })
        .filter(
          (entry) =>
            entry.isDirectory() &&
            existsSync(`${root}/${entry.name}/package.json`),
        )
        .map((entry) => `${root}/${entry.name}`)
    : [],
)

if (workspaces.length === 0) {
  process.exit(0)
}

const args = [
  'run',
  script,
  '--if-present',
  ...workspaces.flatMap((dir) => ['-w', dir]),
]
execFileSync('npm', args, { stdio: 'inherit' })
