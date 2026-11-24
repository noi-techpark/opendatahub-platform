import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { syncTheme, themeFiles, type ThemeSources } from './theme.ts'

function sources(): ThemeSources {
  return {
    login: {
      en: { doLogIn: 'Sign in' },
      it: { doLogIn: 'Accedi' },
      de: { doLogIn: 'Anmelden' },
    },
    themeOnly: {
      en: { errorTitle: "Something isn't right" },
      it: { errorTitle: 'Qualcosa è andato storto' },
      de: { errorTitle: 'Etwas ist schiefgelaufen' },
    },
  }
}

describe('themeFiles', () => {
  it('writes login keys, then theme-only keys', () => {
    const files = themeFiles(sources())
    expect(Object.keys(files)).toEqual([
      'messages_en.properties',
      'messages_it.properties',
      'messages_de.properties',
    ])
    expect(files['messages_it.properties']).toContain(
      'doLogIn=Accedi\nerrorTitle=Qualcosa \\u00E8 andato storto\n',
    )
    expect(files['messages_en.properties']).toContain(
      "errorTitle=Something isn''t right",
    )
  })

  it('fails when a locale lacks a key', () => {
    const broken = sources()
    delete broken.login.de.doLogIn
    expect(() => themeFiles(broken)).toThrow(/de differs from en/)
  })

  it('fails when a key is both shared and theme-only', () => {
    const broken = sources()
    for (const locale of ['en', 'it', 'de'] as const) {
      broken.themeOnly[locale].doLogIn = 'x'
    }
    expect(() => themeFiles(broken)).toThrow(/theme-only/)
  })
})

describe('syncTheme', () => {
  it('reports stale files without writing, then writes them', () => {
    const dir = mkdtempSync(join(tmpdir(), 'theme-'))
    writeFileSync(join(dir, 'messages_en.properties'), 'old=1\n')

    const stale = syncTheme(sources(), dir, false)
    expect(stale).toHaveLength(3)
    expect(readFileSync(join(dir, 'messages_en.properties'), 'utf8')).toBe(
      'old=1\n',
    )

    syncTheme(sources(), dir, true)
    expect(syncTheme(sources(), dir, false)).toEqual([])
  })
})
