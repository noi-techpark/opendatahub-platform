#!/usr/bin/env node
import { writeFileSync } from 'node:fs'
import { renderConfigFromEnv } from './render.ts'

const target = process.argv[2]

try {
  const source = renderConfigFromEnv(process.env)
  if (target) {
    writeFileSync(target, source)
  } else {
    process.stdout.write(source)
  }
} catch (error) {
  process.stderr.write(`${(error as Error).message}\n`)
  process.exit(1)
}
