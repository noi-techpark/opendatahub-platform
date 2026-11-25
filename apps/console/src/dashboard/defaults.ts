import { flow, refreshDerived, withCells } from './layout.ts'
import { hintsOf, manifestById } from './manifests.ts'
import { storedOptions } from './options.ts'
import { starterOptions } from './starters.ts'
import type { PlacedWidget } from './types.ts'

/** What the old overview showed, as widgets: the tools, the access and the tokens, then Databrowser shortcuts. */
const standard = [
  'console.tools',
  'console.access',
  'console.tokens',
  'odh-databrowser-links',
]
// A person who holds no role yet sees how to get access before the tokens that need it.
const withRoles = [
  'console.tools',
  'console.tokens',
  'console.access',
  'odh-databrowser-links',
]

export interface DefaultContext {
  /** Holds no role anywhere: the person who just arrived. */
  newcomer: boolean
}

export function defaultWidgets({ newcomer }: DefaultContext): PlacedWidget[] {
  const types = (newcomer ? standard : withRoles).filter(manifestById)
  const sizes = Object.fromEntries(
    types.map((type) => [type, manifestById(type)!.defaultSize]),
  )
  const placed = flow(types, sizes, 12)
  const widgets: PlacedWidget[] = types.map((type) => {
    const manifest = manifestById(type)!
    return {
      id: `w-${type.replace(/^console\.|^odh-/, '')}`,
      type,
      options: storedOptions(manifest, starterOptions(manifest)).options,
      layout: { lg: placed[type]!, md: placed[type]!, xs: placed[type]! },
    }
  })
  const placedWidgets = withCells(widgets, 'lg', placed)
  return refreshDerived(placedWidgets, [], hintsOf(placedWidgets))
}
