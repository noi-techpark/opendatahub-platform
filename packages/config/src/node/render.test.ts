import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { afterEach, describe, expect, it } from 'vitest'
import { parseConfig } from '../runtime/schema/index.ts'
import {
  renderConfigFromEnv,
  renderConfigJs,
  renderRobotsFromEnv,
} from './render.ts'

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
  OPENDATAHUB_WEBSITE_URL: 'https://opendatahub.testingmachine.eu',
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
  it('carries the map style of an app with a map, and nothing for one without', () => {
    expect(evaluate(renderConfigFromEnv(env))).not.toHaveProperty('mapStyleUrl')
    const withMap = evaluate(
      renderConfigFromEnv({
        ...env,
        OPENDATAHUB_MAP_STYLE_URL: 'https://tiles.example/styles/positron',
      }),
    )
    expect(withMap).toMatchObject({
      mapStyleUrl: 'https://tiles.example/styles/positron',
    })
  })

  it('writes a file that loadConfig accepts', () => {
    const config = parseConfig(evaluate(renderConfigFromEnv(env)))
    expect(config.environment).toBe('test')
    expect(config.badge).toBe('TEST')
    expect(config.keycloak.clientId).toBe('opendatahub-backoffice')
  })

  it('defaults the documentation link and the help address, and takes the ones given', () => {
    const plain = parseConfig(evaluate(renderConfigFromEnv(env)))
    expect(plain.docsUrl).toBe('https://docs.opendatahub.com')
    const given = parseConfig(
      evaluate(
        renderConfigFromEnv({
          ...env,
          OPENDATAHUB_DOCS_URL: 'https://docs.example.org',
          OPENDATAHUB_HELP_EMAIL: 'help@example.org',
        }),
      ),
    )
    expect(given.docsUrl).toBe('https://docs.example.org')
    expect(given.helpEmail).toBe('help@example.org')
  })

  it('takes the domain of the shared cookies and the single sign-on timeout, and names the variable of a wrong one', () => {
    const given = parseConfig(
      evaluate(
        renderConfigFromEnv({
          ...env,
          OPENDATAHUB_SSO_TIMEOUT_MS: '2500',
          OPENDATAHUB_COOKIE_DOMAIN: 'opendatahub.testingmachine.eu',
        }),
      ),
    )
    expect(given.ssoTimeoutMs).toBe(2_500)
    expect(given.cookieDomain).toBe('opendatahub.testingmachine.eu')
    expect(() =>
      renderConfigFromEnv({ ...env, OPENDATAHUB_COOKIE_DOMAIN: 'example.org' }),
    ).toThrow(/cookieDomain|OPENDATAHUB_COOKIE_DOMAIN/)
  })

  it('names the variable of a wrong help address', () => {
    expect(() =>
      renderConfigFromEnv({ ...env, OPENDATAHUB_HELP_EMAIL: 'nope' }),
    ).toThrow(/OPENDATAHUB_HELP_EMAIL/)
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

describe('renderRobotsFromEnv', () => {
  it('disallows everything outside production', () => {
    expect(renderRobotsFromEnv(env)).toBe('User-agent: *\nDisallow: /\n')
  })

  it('allows an indexable app in production only', () => {
    const prod = {
      ...env,
      OPENDATAHUB_ENVIRONMENT: 'prod',
      OPENDATAHUB_CATALOG_API_URL: 'https://catalog.opendatahub.com',
      OPENDATAHUB_IAM_URL: 'https://account.opendatahub.com',
      OPENDATAHUB_KEYCLOAK_URL: 'https://auth.opendatahub.com/auth',
      OPENDATAHUB_DISCOVERY_URL: 'https://discovery.opendatahub.com',
      OPENDATAHUB_CONSOLE_URL: 'https://console.opendatahub.com',
      OPENDATAHUB_BACKOFFICE_URL: 'https://backoffice.opendatahub.com',
      OPENDATAHUB_WEBSITE_URL: 'https://opendatahub.com',
    }
    expect(renderRobotsFromEnv(prod)).toBe('User-agent: *\nAllow: /\n')
    expect(
      renderRobotsFromEnv({ ...prod, OPENDATAHUB_INDEXABLE: 'false' }),
    ).toBe('User-agent: *\nDisallow: /\n')
  })

  it('refuses an invalid environment like the config does', () => {
    expect(() => renderRobotsFromEnv({})).toThrow(/OPENDATAHUB_ENVIRONMENT/)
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

  it('writes robots.txt and the CSP include beside the config when given more paths', () => {
    const dir = mkdtempSync(join(tmpdir(), 'opendatahub-config-'))
    directories.push(dir)
    execFileSync(
      'node',
      [
        cli,
        join(dir, 'config.js'),
        join(dir, 'robots.txt'),
        join(dir, 'csp.conf'),
      ],
      { env: { ...env, PATH: process.env.PATH } },
    )
    expect(readFileSync(join(dir, 'csp.conf'), 'utf8')).toMatch(
      /^add_header Content-Security-Policy ".*connect-src 'self' https:\/\/account\.opendatahub\.testingmachine\.eu/,
    )
    expect(readFileSync(join(dir, 'robots.txt'), 'utf8')).toBe(
      'User-agent: *\nDisallow: /\n',
    )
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
