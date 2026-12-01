import { tableUrl } from '@opendatahub/widgets/core'
import { flow, refreshDerived, withCells } from './layout.ts'
import { hintsOf, manifestById, sizeFor } from './manifests.ts'
import { storedOptions } from './options.ts'
import { starterOptions, tableExamples } from './starters.ts'
import type { LayoutContext, PlacedWidget, Size } from './types.ts'

interface Entry {
  id: string
  type: string
  /** Replaces the starter options of the type. */
  options?: Record<string, unknown>
  /** Replaces the manifest's default size. */
  size?: Size
}

const tools: Entry = { id: 'w-tools', type: 'console.tools' }
const tokens: Entry = { id: 'w-tokens', type: 'console.tokens' }

const shortcutIds = {
  parking: 'w-link-parking',
  accommodation: 'w-link-accommodation',
} as const

// The shortcuts fill the row the tokens leave, as tall as the tiles beside them.
function shortcuts(origin: string | undefined): Entry[] {
  if (!origin) return []
  return (['parking', 'accommodation'] as const).map((name) => ({
    id: shortcutIds[name],
    type: 'console.link',
    options: {
      title: tableExamples[name].label,
      url: tableUrl(origin, tableExamples[name]) ?? '',
    },
    size: { w: 4, h: 3 },
  }))
}

/**
 * What the old overview showed, as widgets: the tools and the tokens, then Databrowser shortcuts,
 * which need the environment to say where the Databrowser is.
 */
export function defaultWidgets({
  tools: toolCount,
  databrowserOrigin,
}: LayoutContext): PlacedWidget[] {
  const entries = [tools, tokens, ...shortcuts(databrowserOrigin)].filter(
    (entry) => manifestById(entry.type),
  )
  const sizes = Object.fromEntries(
    entries.map((entry) => [
      entry.id,
      entry.size ?? sizeFor(manifestById(entry.type)!, { tools: toolCount }),
    ]),
  )
  // The tile beside the tools is as tall as the tools, so no gap is left under it.
  const beside = entries[entries.findIndex((e) => e === tools) + 1]
  if (beside && sizes[beside.id]!.w + sizes[tools.id]!.w <= 12) {
    sizes[beside.id] = { ...sizes[beside.id]!, h: sizes[tools.id]!.h }
  }
  const placed = flow(
    entries.map((entry) => entry.id),
    sizes,
    12,
  )
  const widgets: PlacedWidget[] = entries.map((entry) => {
    const manifest = manifestById(entry.type)!
    return {
      id: entry.id,
      type: entry.type,
      options: storedOptions(
        manifest,
        entry.options ?? starterOptions(manifest),
      ).options,
      layout: {
        lg: placed[entry.id]!,
        md: placed[entry.id]!,
        xs: placed[entry.id]!,
      },
    }
  })
  const placedWidgets = withCells(widgets, 'lg', placed)
  return refreshDerived(
    placedWidgets,
    [],
    hintsOf(placedWidgets, undefined, { tools: toolCount }),
  )
}
