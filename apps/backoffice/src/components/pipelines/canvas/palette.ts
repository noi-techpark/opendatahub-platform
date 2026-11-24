import {
  ENHANCEMENT_USES,
  STEP_ID_PATTERN,
  type FlowDoc,
  type NewStep,
} from '../../../flowdoc/index.ts'
import { areaOf, scriptName } from './model.ts'
import type { ScriptSummary, StepArea, StepType } from './types.ts'

// What a dragged picker entry carries.
export const PICKER_DRAG_TYPE = 'application/x-opendatahub-step'

export interface PaletteEntry {
  key: string
  kind: NewStep['kind']
  uses: string
  title: string
  // One line, in plain words, saying what the step does.
  description: string
  detail: string
  // The step is usually a finally step: it writes what the run produced, whatever its outcome.
  suggestsFinally: boolean
  // The group of the nodes panel the entry is listed under: a step type category, or `script`.
  category: string
  // The icon family of the entry.
  area: StepArea
}

export const SCRIPTS_CATEGORY = 'script'

const categoryOrder = ['fetch', 'read', 'query', 'script', 'layers', 'write']

export interface PaletteGroup {
  category: string
  entries: PaletteEntry[]
}

// The entries grouped by category in the order of the nodes panel; a category without entries is left out.
export function groupEntries(entries: PaletteEntry[]): PaletteGroup[] {
  const groups = new Map<string, PaletteEntry[]>()
  for (const entry of entries) {
    groups.set(entry.category, [...(groups.get(entry.category) ?? []), entry])
  }
  const rank = (category: string) => {
    const at = categoryOrder.indexOf(category)
    return at < 0 ? categoryOrder.length : at
  }
  return [...groups.entries()]
    .map(([category, list]) => ({
      category,
      entries: [...list].sort((a, b) => a.title.localeCompare(b.title)),
    }))
    .sort((a, b) => rank(a.category) - rank(b.category))
}

export function paletteEntries(
  stepTypes: StepType[],
  scripts: ScriptSummary[],
): PaletteEntry[] {
  return [
    ...stepTypes.map((type) => ({
      key: `${type.kind}:${type.uses}`,
      kind: type.kind,
      uses: type.uses,
      title: type.title,
      description: type.summary,
      detail: type.uses,
      suggestsFinally: type.uses === ENHANCEMENT_USES,
      category: type.category,
      area: areaOf(type.kind, type.uses, type.category),
    })),
    ...scripts.map((script) => ({
      key: `script:${script.name}`,
      kind: 'script' as const,
      uses: script.name,
      title: script.name,
      description: script.description ?? '',
      detail: `script, ${script.language}`,
      suggestsFinally: false,
      category: SCRIPTS_CATEGORY,
      area: 'script' as const,
    })),
  ]
}

export function filterEntries(
  entries: PaletteEntry[],
  query: string,
): PaletteEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return entries.filter((entry) => {
    const haystack = `${entry.title} ${entry.description} ${entry.uses} ${entry.category}`
    return words.every((word) => haystack.toLowerCase().includes(word))
  })
}

// A kebab-case id from the step type (`geo.ingest` gives `geo-ingest`), numbered when taken.
export function newStepId(flow: FlowDoc, uses: string): string {
  const slug = scriptName(uses)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const base = STEP_ID_PATTERN.test(slug) ? slug.slice(0, 56) : 'step'
  let id = base
  for (let n = 2; flow.graph.has(id); n++) {
    id = `${base}-${n}`
  }
  return id
}
