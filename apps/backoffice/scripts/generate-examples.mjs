// Emits every success-response example of the catalog and orchestrator contracts as typed
// constants, so mock fixtures fail typechecking as soon as a contract drifts from them.
import { readFile, writeFile } from 'node:fs/promises'
import { parse } from 'yaml'
import { format } from 'prettier'

const contracts = [
  { name: 'catalog', operations: 'catalogValues.operations' },
  { name: 'orchestrator', operations: 'orchestratorValues.operations' },
]

function resolve(document, value) {
  if (!value || typeof value !== 'object' || !value.$ref) return value
  const path = value.$ref.replace(/^#\//, '').split('/')
  return resolve(
    document,
    path.reduce((node, key) => node[key], document),
  )
}

function exampleOf(document, media) {
  if ('example' in media) return media.example
  const first = Object.values(media.examples || {})[0]
  return first ? resolve(document, first).value : undefined
}

function responseExamples(document) {
  const found = []
  for (const methods of Object.values(document.paths)) {
    for (const operation of Object.values(methods)) {
      if (!operation?.operationId) continue
      for (const [code, raw] of Object.entries(operation.responses || {})) {
        if (!/^2\d\d$/.test(code)) continue
        const response = resolve(document, raw)
        for (const [type, media] of Object.entries(response.content || {})) {
          const value = exampleOf(document, media)
          if (
            value !== undefined &&
            !found.some((item) => item.id === operation.operationId)
          )
            found.push({ id: operation.operationId, code, type, value })
        }
      }
    }
  }
  return found
}

let source =
  "import { catalogValues, orchestratorValues } from '@opendatahub/api'\n\n"
for (const contract of contracts) {
  const document = parse(
    await readFile(
      new URL(
        `../../../packages/api/contracts/${contract.name}.openapi.yaml`,
        import.meta.url,
      ),
      'utf8',
    ),
  )
  const entries = responseExamples(document).map(
    ({ id, code, type, value }) =>
      `  ${id}: ${JSON.stringify(value)} satisfies ${contract.operations}['${id}']['responses'][${code}]['content']['${type}'],`,
  )
  source += `export const ${contract.name}Examples = {\n${entries.join('\n')}\n}\n`
}

await writeFile(
  new URL('../test/mocks/contract-examples.ts', import.meta.url),
  await format(source, {
    parser: 'typescript',
    singleQuote: true,
    semi: false,
  }),
)
