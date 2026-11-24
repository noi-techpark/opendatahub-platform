import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { afterEach, describe, expect, it } from 'vitest'
import { parseConfig } from '../runtime/schema/index.ts'
import { renderConfigFromEnv, renderConfigJs } from './render.ts'

const env = {
  OPENDATAHUB_ENVIRONMENT: 'test',
  OPENDATAHUB_CATALOG_API_URL: 'https://catalog.opendatahub.testingmachine.eu',
  OPENDATAHUB_IAM_URL: 'https://account.opendatahub.testingmachine.eu',
  OPENDATAHUB_KEYCLOAK_URL: 'https://auth.opendatahub.testingmachine.eu/auth',
  OPENDATAHUB_KEYCLOAK_REALM: 'noi',
  OPENDATAHUB_KEYCLOAK_CLIENT_ID: 'opendatahub-backoffice',
  OPENDATAHUB_DISCOVERY_URL: 'https://discovery.opendatahub.testingmachine.eu',
  OPENDATAHUB_CONSOLE_URL: 'https://console.opendatahub.testingmachine.eu',
  OPENDATAHUB_BACKOFFICE_URL:
    'https://backoffice.opendatahub.testingmachine.eu',
}

const cli = new URL('./bin.ts', import.meta.url).pathname
const directories: string[] = []

afterEach(() => {
  directories.splice(0).forEach((dir) => rmSync(dir, { recursive: true }))
})

function evaluate(source: string): unknown {
  const sandbox: { __OPENDATAHUB_CONFIG__?: unknown } = {}
  vm.runInNewContext(source, { window: sandbox })
  return sandbox.__OPENDATAHUB_CONFIG__
}

describe('renderConfigFromEnv', () => {
  it('writes a file that loadConfig accepts', () => {
    const config = parseConfig(evaluate(renderConfigFromEnv(env)))
    expect(config.environment).toBe('test')
    expect(config.badge).toBe('TEST')
    expect(config.keycloak.clientId).toBe('opendatahub-backoffice')
  })

  it('names the environment variables that are missing or wrong', () => {
    const { OPENDATAHUB_IAM_URL, ...rest } = env
    void OPENDATAHUB_IAM_URL
    expect(() =>
      renderConfigFromEnv({ ...rest, OPENDATAHUB_ENVIRONMENT: 'staging' }),
    ).toThrow(
      /OPENDATAHUB_ENVIRONMENT: "staging"[\s\S]*OPENDATAHUB_IAM_URL: missing/,
    )
  })
})

describe('renderConfigJs', () => {
  it('cannot be turned into code or closed early by a hostile value', () => {
    const hostile = '"});alert(1);({"</script><script>alert(2)</script> x'
    const source = renderConfigJs({ environment: hostile })
    expect(source).not.toContain('</script>')
    expect(source.split('\n').filter((line) => /alert/.test(line))).toEqual([
      expect.stringContaining('window.__OPENDATAHUB_CONFIG__ ='),
    ])
    expect(evaluate(source)).toEqual({ environment: hostile })
  })
})

describe('the render-config command', () => {
  it('prints the file or writes it to the path given', () => {
    const dir = mkdtempSync(join(tmpdir(), 'opendatahub-config-'))
    directories.push(dir)
    const file = join(dir, 'config.js')
    execFileSync('node', [cli, file], {
      env: { ...env, PATH: process.env.PATH },
    })
    const printed = execFileSync('node', [cli], {
      env: { ...env, PATH: process.env.PATH },
      encoding: 'utf8',
    })
    expect(readFileSync(file, 'utf8')).toBe(printed)
    expect(printed).toContain('"environment":"test"')
  })

  it('fails with the variable names when the environment is incomplete', () => {
    const result = spawnSync('node', [cli], {
      env: { PATH: process.env.PATH ?? '' },
      encoding: 'utf8',
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('OPENDATAHUB_CATALOG_API_URL: missing')
  })
})
