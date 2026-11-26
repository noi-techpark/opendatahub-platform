// @vitest-environment node
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  getDataPlan,
  tokenEnv,
  type SnippetDistribution,
  type SnippetLanguage,
} from './index.ts'

// The generated code is run against two local servers on different ports, which are two origins. The one
// the access URL names ("home") gets the token; the one a response sends the code to ("away") must not.
const available = (command: string, flag = '--version') =>
  spawnSync(command, [flag], { stdio: 'ignore' }).status === 0

const runners: {
  language: SnippetLanguage
  file: string
  command: (file: string) => [string, string[]]
  present: boolean
}[] = [
  {
    language: 'curl',
    file: 'get.sh',
    command: (file) => ['bash', [file]],
    present: available('curl') && available('jq') && available('bash'),
  },
  {
    language: 'python',
    file: 'get.py',
    command: (file) => ['python3', [file]],
    present: available('python3'),
  },
  {
    language: 'javascript',
    file: 'get.mjs',
    command: (file) => [process.execPath, [file]],
    present: true,
  },
  {
    language: 'go',
    file: 'main.go',
    command: (file) => ['go', ['run', file]],
    present: available('go', 'version'),
  },
]

interface Seen {
  home: (string | undefined)[]
  away: (string | undefined)[]
}

let servers: Server[] = []
let directory = ''

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'snippets-'))
})

afterEach(() => {
  for (const server of servers) server.close()
  servers = []
  rmSync(directory, { recursive: true, force: true })
})

function listen(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
): Promise<number> {
  const server = createServer(handler)
  servers.push(server)
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve((server.address() as AddressInfo).port),
    ),
  )
}

async function run(
  runner: (typeof runners)[number],
  code: string,
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  const file = join(directory, runner.file)
  writeFileSync(file, code)
  const [command, args] = runner.command(file)
  const child = spawn(command, args, {
    cwd: directory,
    env: { ...process.env, [tokenEnv]: 'odh_pat_secret' },
  })
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', (chunk) => (stdout += chunk))
  child.stderr.on('data', (chunk) => (stderr += chunk))
  const status = await new Promise<number | null>((resolve) =>
    child.on('close', resolve),
  )
  return { status, stdout, stderr }
}

const service = {
  title: { en: 'API' },
  authentication: 'optional',
} as const

function distribution(
  standard: SnippetDistribution['standard'],
  accessURL: string,
  providers: SnippetDistribution['providers'],
): SnippetDistribution {
  return {
    id: 'sample.thing',
    standard,
    mediaType: 'application/json',
    accessURL,
    providers,
  }
}

const open = [{ name: 'Open', closed: false }]
const closed = [{ name: 'Closed', closed: true }]

describe.each(runners.filter((runner) => runner.present))(
  'the token in $language',
  (runner) => {
    describe.each([
      ['optional', open],
      ['required', closed],
    ] as const)('with a token that is %s', (_, providers) => {
      it('goes with NextPage only to the origin of the access URL', async () => {
        const seen: Seen = { home: [], away: [] }
        const away = await listen((request, response) => {
          seen.away.push(request.headers.authorization)
          response.end(JSON.stringify({ Items: [{ id: 2 }], NextPage: null }))
        })
        const home = await listen((request, response) => {
          seen.home.push(request.headers.authorization)
          response.end(
            JSON.stringify({
              Items: [{ id: 1 }],
              NextPage: `http://127.0.0.1:${away}/v1/Poi?pagenumber=2`,
            }),
          )
        })
        const plan = getDataPlan(
          distribution(
            { name: 'opendatahub-content' },
            `http://127.0.0.1:${home}/v1/Poi`,
            providers,
          ),
          service,
        )
        const result = await run(
          runner,
          plan.recipes[1]!.code[runner.language].code,
        )
        expect(result.stderr).toBe('')
        expect(result.stdout.replaceAll(/\s/g, '')).toBe('{"id":1}{"id":2}')
        expect(seen.home).toEqual(['Bearer odh_pat_secret'])
        expect(seen.away).toEqual([undefined])
      }, 120_000)

      it('goes with a GBFS feed only to the origin of the discovery file', async () => {
        const seen: Seen = { home: [], away: [] }
        const away = await listen((request, response) => {
          seen.away.push(request.headers.authorization)
          response.end(JSON.stringify({ data: { stations: [] } }))
        })
        const home = await listen((request, response) => {
          seen.home.push(request.headers.authorization)
          response.end(
            JSON.stringify({
              data: {
                feeds: [
                  {
                    name: 'station_status',
                    url: `http://127.0.0.1:${away}/station_status.json`,
                  },
                ],
              },
            }),
          )
        })
        const plan = getDataPlan(
          distribution(
            { name: 'gbfs' },
            `http://127.0.0.1:${home}/gbfs.json`,
            providers,
          ),
          service,
        )
        const result = await run(
          runner,
          plan.recipes[1]!.code[runner.language].code,
        )
        expect(result.stderr).toBe('')
        expect(result.stdout).toContain('"stations"')
        expect(seen.home).toEqual(['Bearer odh_pat_secret'])
        expect(seen.away).toEqual([undefined])
      }, 120_000)

      it('does not follow a redirect to another origin', async () => {
        const seen: Seen = { home: [], away: [] }
        const away = await listen((request, response) => {
          seen.away.push(request.headers.authorization)
          response.end('<ServiceDelivery/>')
        })
        const home = await listen((request, response) => {
          seen.home.push(request.headers.authorization)
          response.writeHead(302, {
            location: `http://127.0.0.1:${away}/siri.xml`,
          })
          response.end()
        })
        const plan = getDataPlan(
          distribution(
            { name: 'siri' },
            `http://127.0.0.1:${home}/siri?datasetId=op`,
            providers,
          ),
          service,
        )
        const result = await run(
          runner,
          plan.recipes[0]!.code[runner.language].code,
        )
        expect(result.stderr).not.toContain('Error')
        expect(result.status).toBe(0)
        expect(seen.home).toEqual(['Bearer odh_pat_secret'])
        expect(seen.away).toEqual([undefined])
      }, 120_000)
    })
  },
)
