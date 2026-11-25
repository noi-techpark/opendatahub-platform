import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ESLint } from 'eslint'
import base from './base.js'
import {
  appBoundaries,
  importBoundaries,
  noNode,
  noNodeFolder,
  noVue,
  noVueFolder,
} from './boundaries.js'

const cwd = mkdtempSync(join(tmpdir(), 'opendatahub-boundaries-'))

async function restrictions(config, file, code) {
  const eslint = new ESLint({
    cwd,
    overrideConfigFile: true,
    overrideConfig: [...base, ...config],
  })
  const [result] = await eslint.lintText(code, { filePath: join(cwd, file) })
  return result.messages
    .filter((message) => message.ruleId === 'no-restricted-imports')
    .map((message) => message.message)
}

const runtime = importBoundaries('config', [
  { dir: 'src/runtime', patterns: [noNode, noNodeFolder] },
])
const identity = importBoundaries('identity', [
  { dir: 'src/core', patterns: [noVue, noVueFolder] },
])
const app = appBoundaries()
const run = (file) => (code) => restrictions(runtime, file, code)

test('browser code may not import Node builtins, prefixed or not', async () => {
  const lint = run('src/runtime/a.ts')
  for (const name of [
    'node:fs',
    'node:fs/promises',
    'fs',
    'fs/promises',
    'child_process',
    'worker_threads',
    'crypto',
    'zlib',
    'stream/web',
  ]) {
    assert.equal(
      (await lint(`import '${name}'`)).length > 0,
      true,
      `${name} must be refused`,
    )
  }
  assert.deepEqual(await lint(`import 'vue'`), [])
})

test('browser code may not import the node/ and vite/ folders or vite', async () => {
  const lint = run('src/runtime/a.ts')
  for (const path of [
    '../node',
    '../node/index.ts',
    '../vite',
    '../vite/plugin.ts',
    'vite',
  ]) {
    assert.equal(
      (await lint(`import '${path}'`)).length > 0,
      true,
      `${path} must be refused`,
    )
  }
  assert.deepEqual(await run('src/node/a.ts')(`import 'node:fs'`), [])
})

test('a relative import may not cross into another package', async () => {
  for (const path of [
    '../../../auth/src/core/index.ts',
    '../../../../packages/auth/src/core/index.ts',
    '../../../api/test/support.ts',
    '../../../identity/src/core/index.ts',
  ]) {
    assert.equal(
      (await restrictions(identity, 'src/core/a.ts', `import '${path}'`))
        .length > 0,
      true,
      `${path} must be refused`,
    )
  }
  assert.deepEqual(
    await restrictions(identity, 'src/core/a.ts', `import './roles.ts'`),
    [],
  )
})

test('the direction of dependencies holds', async () => {
  const lint = (code) => restrictions(identity, 'src/core/a.ts', code)
  assert.deepEqual(await lint(`import '@opendatahub/auth'`), [])
  assert.equal((await lint(`import '@opendatahub/ui-shell'`)).length, 1)
  assert.equal((await lint(`import '@opendatahub/auth/src/x.ts'`)).length, 1)
})

test('an app may use every package through its exports, and nothing else', async () => {
  const lint = (code, file = 'src/views/Home.ts') =>
    restrictions(app, file, code)
  for (const name of [
    'config',
    'api',
    'auth',
    'identity',
    'ui-shell',
    'i18n',
  ]) {
    assert.deepEqual(await lint(`import '@opendatahub/${name}'`), [])
  }
  assert.deepEqual(await lint(`import '@opendatahub/auth/vue'`), [])
  assert.equal(
    (await lint(`import '@opendatahub/auth/src/core/index.ts'`)).length > 0,
    true,
  )
  assert.equal(
    (await lint(`import '../../../../packages/auth/src/index.ts'`)).length > 0,
    true,
  )
  assert.equal(
    (await lint(`import '../../../console/src/main.ts'`)).length > 0,
    true,
  )
  assert.equal((await lint(`import '../../test/helpers.ts'`)).length > 0, true)
  assert.deepEqual(
    await lint(`import '../test/helpers.ts'`, 'src/views/Home.test.ts'),
    [],
  )
})

test('catalog-ui uses config, api and i18n; apps use it and the shell does not', async () => {
  const catalogUi = importBoundaries('catalog-ui', [
    { dir: 'src/core', patterns: [noVue, noVueFolder] },
  ])
  const lint = (code, file = 'src/vue/a.ts') =>
    restrictions(catalogUi, file, code)
  for (const name of ['config', 'api', 'i18n']) {
    assert.deepEqual(await lint(`import '@opendatahub/${name}'`), [])
  }
  for (const name of ['auth', 'identity', 'ui-shell']) {
    assert.equal(
      (await lint(`import '@opendatahub/${name}'`)).length,
      1,
      `${name} must be refused`,
    )
  }
  assert.ok((await lint(`import 'vue'`, 'src/core/a.ts')).length > 0)
  assert.deepEqual(
    await restrictions(
      app,
      'src/views/Home.ts',
      `import '@opendatahub/catalog-ui/vue'`,
    ),
    [],
  )
  assert.equal(
    (
      await restrictions(
        importBoundaries('ui-shell'),
        'src/a.ts',
        `import '@opendatahub/catalog-ui'`,
      )
    ).length,
    1,
  )
})

test('an unknown package name is a mistake, not an app', () => {
  assert.throws(() => importBoundaries('discovery'), /Unknown package/)
})

test('framework-free code may not import vue or vue-i18n, nor the vue/ folder', async () => {
  const lint = (code) => restrictions(identity, 'src/core/a.ts', code)
  for (const name of ['vue', 'vue-i18n', 'pinia', '../vue/index.ts']) {
    assert.equal(
      (await lint(`import '${name}'`)).length > 0,
      true,
      `${name} must be refused`,
    )
  }
  assert.deepEqual(
    await restrictions(identity, 'src/vue/a.ts', `import 'vue-i18n'`),
    [],
  )
})
