import { normalizeOptions } from '@opendatahub/widgets/core'
import type { Options, WidgetSchema } from '@opendatahub/widgets/core'
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { sizeFor } from '../dashboard/manifests.ts'
import { storedOptions } from '../dashboard/options.ts'
import { keptOptions } from '../dashboard/store-options.ts'
import type { StoreWidget } from '../dashboard/store-api.ts'
import type { Cell, Size, WidgetManifest } from '../dashboard/types.ts'
import type { Dashboard } from './use-dashboard.ts'

/** The widget being added: in the draft already, removed again unless the person keeps it. */
export interface Pending {
  id: string
  manifest: WidgetManifest
  /** The form's schema: the manifest's, or the option list a store component publishes. */
  schema: WidgetSchema
  /** Set for a component of the webcomponent store. */
  store?: StoreWidget
  /** The options came from a link, not from the widget's starting values. */
  prefilled: boolean
  /** Where the dashboard's undo history stood before the widget was put in. */
  point: number
}

export interface ChooseOptions {
  options?: Options
  store?: StoreWidget
}

/**
 * "Add widget" as an insertion into the dashboard itself: choosing a widget puts it into the draft
 * at once, where it is seen at its real size among the others; the options and the size change it
 * there, and it is kept, or taken out again with every step made on it.
 */
export function useAddFlow(
  dash: Dashboard,
  starterOptions: (manifest: WidgetManifest) => Options,
) {
  const open = ref(false)
  /** The free area "Add here" was chosen for; the widget goes there and fits in it if it can. */
  const target = ref<Cell>()
  const pending = shallowRef<Pending>()
  const added = shallowRef<{ id: string; point: number }>()

  const cell = computed(() => {
    const id = pending.value?.id
    return dash.widgets.find((widget) => widget.id === id)?.layout.lg
  })

  function start(at?: Cell) {
    if (!dash.editing) dash.startEdit()
    discard()
    target.value = at
    open.value = true
  }

  function choose(
    manifest: WidgetManifest,
    { options, store }: ChooseOptions = {},
  ): string | null {
    discard()
    if (!dash.editing) dash.startEdit()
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
    })
    if (!id) return null
    pending.value = {
      id,
      manifest,
      schema,
      ...(store ? { store } : {}),
      prefilled: options !== undefined,
      point,
    }
    added.value = undefined
    open.value = true
    return id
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
    if (manifest.source !== 'store') {
      return storedOptions(manifest, options).options
    }
    return keptOptions(normalizeOptions(schema, options).options)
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

  /** Keeps the widget; one Undo takes it out again, while nothing else was changed since. */
  function commit(): string | undefined {
    const current = pending.value
    if (!current) return undefined
    dash.squash(current.point)
    added.value = { id: current.id, point: current.point }
    pending.value = undefined
    target.value = undefined
    return current.id
  }

  function discard() {
    const current = pending.value
    pending.value = undefined
    if (current && dash.editing) dash.rollback(current.point)
  }

  function close() {
    discard()
    open.value = false
    target.value = undefined
  }

  /** Undo of the widget last kept, offered while it is the last change. */
  const canUndoAdded = computed(
    () =>
      !!added.value && dash.editing && dash.mark() === added.value.point + 1,
  )

  function undoAdded() {
    if (canUndoAdded.value) dash.undo()
    added.value = undefined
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
      open.value = false
      target.value = undefined
    },
  )

  return reactive({
    open,
    target,
    pending,
    added,
    cell,
    canUndoAdded,
    start,
    choose,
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
