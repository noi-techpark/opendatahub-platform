import { builtinModules } from 'node:module'

/**
 * Which workspace packages each package may import. The direction is
 * config <- api <- auth <- identity <- ui-shell <- apps, with i18n, pin and widgets leaves.
 */
export const allowedImports = {
  config: [],
  api: ['config'],
  auth: ['config', 'api'],
  identity: ['config', 'api', 'auth'],
  i18n: [],
  'catalog-ui': ['config', 'api', 'i18n'],
  pin: [],
  widgets: [],
  'ui-shell': ['config', 'api', 'auth', 'identity', 'i18n'],
}

export const appNames = [
  'discovery',
  'console',
  'backoffice',
  'search-element',
  'map-element',
  'changelog-element',
]

const scope = '@opendatahub'
const testFiles = '**/*.test.ts'
const direction =
  'dependencies run config <- api <- auth <- identity <- ui-shell <- apps'

function patternsFor(name, allowed) {
  const upward = Object.keys(allowedImports)
    .filter((other) => other !== name && !allowed.includes(other))
    .map((other) => ({
      group: [`${scope}/${other}`, `${scope}/${other}/*`],
      message: `${scope}/${name} must not depend on ${scope}/${other}: ${direction}.`,
    }))
  const internals = {
    group: [
      `${scope}/*/src`,
      `${scope}/*/src/*`,
      `${scope}/*/test`,
      `${scope}/*/test/*`,
    ],
    message: 'Import a package through its exports, never its src/ or test/.',
  }
  // A relative path cannot say how far it climbs, so what it names is banned: the src/ and test/
  // folders of every package and app.
  const crossing = {
    group: [
      ...[...Object.keys(allowedImports), ...appNames].flatMap((other) => [
        `../**/${other}/src/**`,
        `../**/${other}/test/**`,
      ]),
      '../**/packages/*/**',
      '../**/apps/*/**',
    ],
    message:
      'A relative import must stay inside its package; use the package name to reach another.',
  }
  return [...upward, internals, crossing]
}

function restricted(files, patterns, extra = {}) {
  return {
    files,
    ...extra,
    rules: { 'no-restricted-imports': ['error', { patterns }] },
  }
}

function boundaries(name, allowed, scopes) {
  const base = patternsFor(name, allowed)
  const testHelpers = {
    group: ['**/test/**', '**/test'],
    message: 'test/ helpers are for *.test.ts files only.',
  }
  const everywhere = [{ dir: 'src', patterns: [] }, ...scopes]
  return everywhere.flatMap(({ dir, patterns }) => [
    restricted([`${dir}/**/*.{ts,vue}`], [...base, ...patterns, testHelpers], {
      ignores: [`${dir}/**/${testFiles}`],
    }),
    restricted([`${dir}/**/${testFiles}`], [...base, ...patterns]),
  ])
}

/**
 * Import boundaries of one package. Every extra scope is a directory with its own bans; test files
 * of a scope keep the scope's bans and may additionally import the package's test/ helpers.
 *
 * @param {string} name package name without the @opendatahub/ scope
 * @param {{ dir: string, patterns: { group: string[], message: string }[] }[]} scopes
 */
export function importBoundaries(name, scopes = []) {
  const allowed = allowedImports[name]
  if (!allowed) {
    throw new Error(
      `Unknown package "${name}" in @opendatahub/eslint-config/boundaries; use appBoundaries() for an app.`,
    )
  }
  return boundaries(name, allowed, scopes)
}

/**
 * Import boundaries of an app: every package through its exports, nothing deeper, and no relative
 * path into another package or app. Same scopes as `importBoundaries`.
 */
export function appBoundaries(scopes = []) {
  return boundaries('app', Object.keys(allowedImports), scopes)
}

export const noVue = {
  group: [
    'vue',
    'vue/*',
    '@vue/*',
    '*.vue',
    '@vueuse/*',
    'pinia',
    'vue-router',
    'vue-i18n',
  ],
  message:
    'This code is framework-free: Vue belongs to the vue/ folder of the package.',
}

const builtins = builtinModules.filter((name) => !name.startsWith('_'))

export const noNode = {
  group: [
    'node:*',
    ...builtins.flatMap((name) => [name, `${name}/*`]),
    'vite',
    'vite/*',
  ],
  message:
    'This code runs in the browser: Node and Vite belong to the node/ and vite/ folders.',
}

export const noNodeFolder = {
  group: ['**/node', '**/node/*', '**/vite', '**/vite/*'],
  message:
    'Browser code must not import the Node and Vite parts that sit beside it.',
}

export const noVueFolder = {
  group: ['**/vue', '**/vue/*'],
  message: 'The core must not import the Vue bindings that sit on top of it.',
}
