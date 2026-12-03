import type { Options, WidgetSchema } from '@opendatahub/widgets/core'
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { sizeFor } from '../dashboard/manifests.ts'
import { storedOptions } from '../dashboard/options.ts'
import type { StoreWidget } from '../dashboard/store-api.ts'
import type { Cell, Size, WidgetManifest } from '../dashboard/types.ts'
import type { Dashboard } from './use-dashboard.ts'

/** Where a widget came from when a tool of the platform sent it: a pin. */
export interface Origin {
  /** The tool, from the pin allowlist. */
  tool: string
  /** The kind of thing it pinned. */
  kind: string
  /** The options the view owns: shown as facts, never edited in the form. */
  fixed: string[]
}

/** The widget being added: in the draft already, removed again unless the person keeps it. */
export interface Pending {
  id: string
  manifest: WidgetManifest
  /** The form's schema: the manifest's, or the option list a store component publishes. */
  schema: WidgetSchema
  /** Set for a component of the webcomponent store. */
  store?: StoreWidget
  /** Set for a pin from another tool. */
  origin?: Origin
  /** The options a link gave, when the widget did not start from its own starting values. */
  given?: Options
  /** Where the dashboard's undo history stood before the widget was put in. */
  point: number
}

export interface ChooseOptions {
  options?: Options
  store?: StoreWidget
  origin?: Origin
}

/** Why a widget could not be put in, worded by whoever knows: the rail shows it in place of a draft. */
export interface Problem {
  title: string
  text: string
  /** The tool whose link it was. */
  tool?: string
  /** Offers to ask for the access the widget needs. */
  request?: boolean
  /** The dashboard can take another widget, so the list of widgets is offered. */
  browse: boolean
}

/**
 * "Add widget" as an insertion into the dashboard itself: choosing a widget puts it into the draft
 * at once, where it is seen at its real size among the others; the options and the size change it
 * there, and it is kept, or taken out again with every step made on it. Every way a widget arrives
 * (the list of widgets, a pin, a link of the webcomponent store) goes through `choose`.
 */
export function useAddFlow(
  dash: Dashboard,
  starterOptions: (manifest: WidgetManifest) => Options,
) {
  const open = ref(false)
  /** The draft is folded into a bar, so the dashboard under the panel can be seen. */
  const minimized = ref(false)
  /** The free area "Add here" was chosen for; the widget goes there and fits in it if it can. */
  const target = ref<Cell>()
  const pending = shallowRef<Pending>()
  const problem = shallowRef<Problem>()
  const added = shallowRef<{
    id: string
    point: number
    /** Editing began with the flow that added it. */
    openedEditing: boolean
  }>()
  /** Editing began with the flow, so leaving it without a change ends editing too. */
  let openedEditing = false

  const cell = computed(() => {
    const id = pending.value?.id
    return dash.widgets.find((widget) => widget.id === id)?.layout.lg
  })

  function beginEditing() {
    if (dash.editing) return
    openedEditing = true
    dash.startEdit()
  }

  function endEditing() {
    if (openedEditing && !dash.dirty) dash.cancel()
    openedEditing = false
  }

  function start(at?: Cell) {
    beginEditing()
    discard()
    problem.value = undefined
    target.value = at
    minimized.value = false
    open.value = true
  }

  function choose(
    manifest: WidgetManifest,
    { options, store, origin }: ChooseOptions = {},
  ): string | null {
    discard()
    problem.value = undefined
    beginEditing()
    const point = dash.mark()
    const schema = store?.options.schema ?? manifest.options
    const initial = correct(
      manifest,
      schema,
      options ?? starterOptions(manifest),
    )
    const id = dash.add(manifest.id, initial, {
      at: target.value,
      ...(target.value ? { size: fitted(manifest, target.value) } : {}),
      ...(store ? { store: store.ref } : {}),
      ...(origin
        ? {
            pinned: {
              tool: origin.tool,
              kind: origin.kind,
              at: new Date().toISOString(),
            },
          }
        : {}),
    })
    if (!id) {
      endEditing()
      return null
    }
    pending.value = {
      id,
      manifest,
      schema,
      ...(store ? { store } : {}),
      ...(origin ? { origin } : {}),
      ...givenBy(options, initial),
      point,
    }
    added.value = undefined
    minimized.value = false
    open.value = true
    return id
  }

  /** The rail answers with a problem in place of a draft; nothing was put into the dashboard, and editing does not begin for it. */
  function fail(reason: Problem) {
    discard()
    target.value = undefined
    problem.value = reason
    minimized.value = false
    open.value = true
  }

  /** What the link gave, as the widget took it: only the options the link named, and nothing at all when it named none. */
  function givenBy(link: Options | undefined, taken: Options) {
    const given = Object.fromEntries(
      Object.entries(taken).filter(([key]) => link && key in link),
    )
    return Object.keys(given).length > 0 ? { given } : {}
  }

  function minimize(value: boolean) {
    minimized.value = value
  }

  function fitted(manifest: WidgetManifest, area: Cell): Size {
    const size = sizeFor(manifest)
    return {
      w: Math.max(manifest.minSize.w, Math.min(size.w, area.w)),
      h: Math.max(manifest.minSize.h, Math.min(size.h, area.h)),
    }
  }

  function correct(
    manifest: WidgetManifest,
    schema: WidgetSchema,
    options: Options,
  ): Options {
    return storedOptions(manifest, options, schema).options
  }

  /** The options the form holds now, corrected, shown by the widget in the grid at once. */
  function update(options: Options) {
    const current = pending.value
    if (!current) return
    dash.setOptions(
      current.id,
      correct(current.manifest, current.schema, options),
    )
  }

  function resize(size: Size) {
    const current = pending.value
    if (!current || !cell.value) return
    dash.resizeWidget(
      'lg',
      current.id,
      size.w - cell.value.w,
      size.h - cell.value.h,
    )
  }

  function nudge(dx: number, dy: number) {
    if (pending.value) dash.moveWidget('lg', pending.value.id, dx, dy)
  }

  /** Keeps the widget and closes the panel; one Undo takes it out again, while nothing else was changed since. */
  function commit(): string | undefined {
    const current = pending.value
    if (!current) return undefined
    dash.squash(current.point)
    added.value = {
      id: current.id,
      point: current.point,
      openedEditing,
    }
    pending.value = undefined
    target.value = undefined
    open.value = false
    openedEditing = false
    return current.id
  }

  function discard() {
    const current = pending.value
    pending.value = undefined
    if (current && dash.editing) dash.rollback(current.point)
  }

  /** Leaves without adding: the draft goes back to before the widget, and editing ends when the flow began it and nothing else changed. */
  function close() {
    discard()
    problem.value = undefined
    open.value = false
    target.value = undefined
    endEditing()
  }

  /** Undo of the widget last kept, offered while it is the last change. */
  const canUndoAdded = computed(
    () =>
      !!added.value && dash.editing && dash.mark() === added.value.point + 1,
  )

  /** Takes the added widget out again; editing ends too when the flow began it and nothing else is changed. */
  function undoAdded() {
    const last = added.value
    if (canUndoAdded.value) dash.undo()
    added.value = undefined
    if (last?.openedEditing && !dash.dirty) dash.cancel()
  }

  // An undo past the insertion, or the end of editing, leaves nothing pending.
  watch(
    () => dash.widgets,
    (widgets) => {
      const id = pending.value?.id
      if (id && !widgets.some((widget) => widget.id === id)) {
        pending.value = undefined
      }
    },
  )
  watch(
    () => dash.editing,
    (editing) => {
      if (editing) return
      pending.value = undefined
      added.value = undefined
      target.value = undefined
      openedEditing = false
      if (!problem.value) open.value = false
    },
  )

  return reactive({
    open,
    minimized,
    pending,
    problem,
    cell,
    canUndoAdded,
    start,
    choose,
    fail,
    minimize,
    update,
    resize,
    nudge,
    commit,
    discard,
    close,
    undoAdded,
  })
}

export type AddFlow = ReturnType<typeof useAddFlow>
