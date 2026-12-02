#!/usr/bin/env node
import { writeFileSync } from 'node:fs'
import {
  renderConfigFromEnv,
  renderCspFromEnv,
  renderRobotsFromEnv,
  renderWidgetHostFromEnv,
  renderWidgetHostServerFromEnv,
} from './render.ts'

const [configPath, robotsPath, cspPath, widgetHostPath, widgetHostServerPath] =
  process.argv.slice(2)

try {
  const source = renderConfigFromEnv(process.env)
  if (configPath) {
    writeFileSync(configPath, source)
  } else {
    process.stdout.write(source)
  }
  if (robotsPath) {
    writeFileSync(robotsPath, renderRobotsFromEnv(process.env))
  }
  if (cspPath) {
    writeFileSync(cspPath, renderCspFromEnv(process.env))
  }
  if (widgetHostPath) {
    writeFileSync(widgetHostPath, renderWidgetHostFromEnv(process.env))
  }
  if (widgetHostServerPath) {
    writeFileSync(
      widgetHostServerPath,
      renderWidgetHostServerFromEnv(process.env),
    )
  }
} catch (error) {
  process.stderr.write(`${(error as Error).message}\n`)
  process.exit(1)
}
