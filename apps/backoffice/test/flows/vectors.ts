import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Vitest runs from the app's folder.
const vectors = join(process.cwd(), 'test/flows')

export interface Vector {
  name: string
  path: string
  text: string
}

function read(directory: string): Vector[] {
  return readdirSync(directory)
    .filter((file) => file.endsWith('.yaml'))
    .sort()
    .map((file) => ({
      name: file.replace(/\.yaml$/, ''),
      path: join(directory, file),
      text: readFileSync(join(directory, file), 'utf8'),
    }))
}

export const validVectors = read(join(vectors, 'valid'))
export const invalidVectors = read(join(vectors, 'invalid'))
export const bundleFlows = read(join(vectors, 'bundle'))

export interface Golden {
  valid: boolean
  problems?: { path: string; message: string }[]
  order?: string[]
  edges?: { from: string; to: string; via?: string }[]
}

export function golden(vector: Vector): Golden {
  const path = vector.path.replace(/\.yaml$/, '.golden.json')
  return JSON.parse(readFileSync(path, 'utf8')) as Golden
}
