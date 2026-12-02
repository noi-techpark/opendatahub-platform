import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ESLint } from 'eslint'
import vue from './vue.js'
import { allowNewTabs } from './new-tabs.js'

const cwd = mkdtempSync(join(tmpdir(), 'opendatahub-new-tabs-'))

async function newTabs(file, code, extra = []) {
  const eslint = new ESLint({
    cwd,
    overrideConfigFile: true,
    overrideConfig: [...vue, ...extra],
  })
  const [result] = await eslint.lintText(code, { filePath: join(cwd, file) })
  return result.messages.filter((message) =>
    /restricted/.test(message.ruleId ?? ''),
  ).length
}

const sfc = (template) => `<template>${template}</template>`

test('a template link may not open a new tab, static or bound', async () => {
  assert.equal(
    await newTabs('src/A.vue', sfc('<a href="x" target="_blank">x</a>')),
    1,
  )
  assert.equal(
    await newTabs('src/A.vue', sfc('<a href="x" :target="t">x</a>')),
    1,
  )
  assert.equal(
    await newTabs('src/A.vue', sfc('<Button href="x" :target="t">x</Button>')),
    1,
  )
  assert.equal(await newTabs('src/A.vue', sfc('<a href="x">x</a>')), 0)
  assert.equal(
    await newTabs('src/A.vue', sfc('<BindingEditor :target="flowTarget" />')),
    0,
  )
})

test('script code may not name _blank or call window.open', async () => {
  assert.equal(await newTabs('src/a.ts', "export const t = '_blank'\n"), 1)
  assert.equal(await newTabs('src/a.ts', "window.open('x')\n"), 1)
})

test('a file the package allows keeps its new tab, and tests are free', async () => {
  const allowed = allowNewTabs(['src/A.vue'])
  assert.equal(
    await newTabs(
      'src/A.vue',
      sfc('<a href="x" target="_blank">x</a>'),
      allowed,
    ),
    0,
  )
  assert.equal(await newTabs('src/a.test.ts', "const t = '_blank'\n"), 0)
})
