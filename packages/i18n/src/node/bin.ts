#!/usr/bin/env node
import { join, resolve } from 'node:path'
import { readSources, syncTheme } from './theme.ts'

const [command, themeArg] = process.argv.slice(2)
if ((command !== 'export' && command !== 'check') || !themeArg) {
  process.stderr.write('usage: bin.ts <export|check> <theme-dir>\n')
  process.exit(2)
}

const theme = resolve(themeArg)
const messagesDir = join(import.meta.dirname, '../../messages')

try {
  const sources = readSources(messagesDir, join(theme, 'theme-messages.json'))
  const target = join(theme, 'opendatahub/login/messages')
  const changed = syncTheme(sources, target, command === 'export')
  if (command === 'check' && changed.length > 0) {
    process.stderr.write(
      `${changed.join(', ')} differ from the messages; run "make theme" and commit the result\n`,
    )
    process.exit(1)
  }
  process.stdout.write(
    command === 'export'
      ? `theme messages: ${changed.length === 0 ? 'unchanged' : `wrote ${changed.join(', ')}`}\n`
      : 'theme messages are up to date\n',
  )
} catch (error) {
  process.stderr.write(`${(error as Error).message}\n`)
  process.exit(1)
}
