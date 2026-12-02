#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import {
  renderConfigFromEnv,
  renderCspFromEnv,
  renderRobotsFromEnv,
  renderWidgetHostFromEnv,
  renderWidgetHostServerFromEnv,
} from './render.ts'

const [
  configPath,
  robotsPath,
  cspPath,
  widgetHostPath,
  widgetHostServerPath,
  trustedStoreTagsPath,
] = process.argv.slice(2)

// The console's build writes the tags of its trusted store widgets; another app has none.
function trustedStoreTags(): string[] {
  if (!trustedStoreTagsPath || !existsSync(trustedStoreTagsPath)) return []
  const tags: unknown = JSON.parse(readFileSync(trustedStoreTagsPath, 'utf8'))
  if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === 'string')) {
    throw new Error(`${trustedStoreTagsPath} is not a JSON array of tags.`)
  }
  return tags
}

try {
  const image = { trustedStoreTags: trustedStoreTags() }
  const source = renderConfigFromEnv(process.env, image)
  if (configPath) {
    writeFileSync(configPath, source)
  } else {
    process.stdout.write(source)
  }
  if (robotsPath) {
    writeFileSync(robotsPath, renderRobotsFromEnv(process.env, image))
  }
  if (cspPath) {
    writeFileSync(cspPath, renderCspFromEnv(process.env, image))
  }
  if (widgetHostPath) {
    writeFileSync(widgetHostPath, renderWidgetHostFromEnv(process.env, image))
  }
  if (widgetHostServerPath) {
    writeFileSync(
      widgetHostServerPath,
      renderWidgetHostServerFromEnv(process.env, image),
    )
  }
} catch (error) {
  process.stderr.write(`${(error as Error).message}\n`)
  process.exit(1)
}
