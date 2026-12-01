import { IamError } from '@opendatahub/api'
import type { IamClient } from '@opendatahub/api'
import type { Options } from '@opendatahub/widgets/core'
import { computed, reactive, ref } from 'vue'
import {
  MAX_DOCUMENT_BYTES,
  documentBytes,
  emptyDocument,
  parseDocument,
  serialize,
} from '../dashboard/document.ts'
import {
  appendLayout,
  cellsOf,
  compact,
  moveBy,
  refreshDerived,
  reorder,
  resizeBy,
  setStackedWidth,
  withCells,
} from '../dashboard/layout.ts'
import type { CellMap } from '../dashboard/layout.ts'
import { hintsOf, manifestById, sizeFor } from '../dashboard/manifests.ts'
import { placeNew } from '../dashboard/placement.ts'
import { MAX_WIDGETS, breakpoints } from '../dashboard/types.ts'
import type {
  Breakpoint,
  Cell,
  DashboardDoc,
  LayoutContext,
  PlacedWidget,
  Pinned,
  Size,
  StoreRef,
} from '../dashboard/types.ts'

export const NAMESPACE = 'console.dashboard'

interface Snapshot {
  widgets: PlacedWidget[]
  custom: Breakpoint[]
}

/** `unsupported` is a document of another schema: shown as read-only, never offered for replacement. */
type Status = 'loading' | 'ready' | 'error' | 'unreadable' | 'unsupported'
export type SaveFailure = 'conflict' | 'error' | 'too-large' | 'too-many' | null

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

let counter = 0
const newId = () =>
  `w-${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`

/** What a new widget carries besides its type and options, and where on the wide grid it goes. */
export interface AddExtras {
  pinned?: Pinned
  store?: StoreRef
  /** The top left corner on the wide grid; without it the widget goes below everything. */
  at?: Pick<Cell, 'x' | 'y'>
  /** The size on the wide grid, in place of the one the widget starts with. */
  size?: Size
}

export interface DashboardDeps {
  iam: Pick<IamClient, 'getData' | 'putData'>
  /** The standard dashboard of this person, for when nothing was ever saved. */
  defaults: () => PlacedWidget[]
  /** What the layout of some widgets depends on besides the widget. */
  context?: () => LayoutContext
}

/**
 * The dashboard of one person: the saved document (or the standard one while nothing was saved),
 * and while editing a draft with an undo history. Nothing is written until `save`, and a write
 * carries the version it read, so another tab's change is a conflict, not a lost update.
 */
export function useDashboard({
  iam,
  defaults,
  context = () => ({ tools: 3 }),
}: DashboardDeps) {
  const hints = (list: PlacedWidget[]) => hintsOf(list, undefined, context())
  const status = ref<Status>('loading')
  const saved = ref<DashboardDoc | null>(null)
  // IAM's ETag of the namespace as last read or written; absent while nothing is stored.
  const version = ref<string | undefined>()
  const usingDefault = ref(false)
  const draft = ref<Snapshot | null>(null)
  const history = ref<Snapshot[]>([])
  const saving = ref(false)
  const failure = ref<SaveFailure>(null)

  const editing = computed(() => draft.value !== null)
  const widgets = computed<PlacedWidget[]>(
    () => draft.value?.widgets ?? saved.value?.widgets ?? [],
  )
  const custom = computed<Breakpoint[]>(
    () => draft.value?.custom ?? saved.value?.custom ?? [],
  )
  const canUndo = computed(() => history.value.length > 0)
  const dirty = computed(
    () =>
      draft.value !== null &&
      JSON.stringify(draft.value) !==
        JSON.stringify({
          widgets: saved.value?.widgets ?? [],
          custom: saved.value?.custom ?? [],
        }),
  )
  const isEmpty = computed(() => widgets.value.length === 0)
  const full = computed(() => widgets.value.length >= MAX_WIDGETS)
  const over = computed(() => widgets.value.length - MAX_WIDGETS)

  async function load() {
    status.value = 'loading'
    draft.value = null
    history.value = []
    failure.value = null
    try {
      const stored = await iam.getData(NAMESPACE)
      version.value = stored?.version
      if (!stored) {
        usingDefault.value = true
        saved.value = { ...emptyDocument(), widgets: defaults() }
        status.value = 'ready'
        return
      }
      const parsed = parseDocument(stored.data, undefined, context())
      if (!parsed.ok) {
        saved.value = emptyDocument()
        status.value =
          parsed.reason === 'unsupported' ? 'unsupported' : 'unreadable'
        return
      }
      usingDefault.value = false
      saved.value = parsed.doc
      status.value = 'ready'
    } catch {
      status.value = 'error'
    }
  }

  function startEdit() {
    if (!saved.value) return
    draft.value = clone({
      widgets: saved.value.widgets,
      custom: saved.value.custom,
    })
    history.value = []
    failure.value = null
  }

  function cancel() {
    draft.value = null
    history.value = []
    failure.value = null
  }

  function mutate(change: (current: Snapshot) => void) {
    if (!draft.value) return
    history.value.push(clone(draft.value))
    change(draft.value)
  }

  function undo() {
    const previous = history.value.pop()
    if (previous) draft.value = previous
  }

  function add(
    type: string,
    options: Options,
    { pinned, store, at, size: given }: AddExtras = {},
  ): string | null {
    const manifest = manifestById(type)
    if (
      !manifest ||
      !draft.value ||
      draft.value.widgets.length >= MAX_WIDGETS
    ) {
      return null
    }
    const id = newId()
    const size = given ?? sizeFor(manifest, context())
    mutate((current) => {
      const lg = placeNew(
        cellsOf(current.widgets, 'lg'),
        id,
        size,
        breakpoints.lg.cols,
        at,
      )
      const layout = appendLayout(current.widgets, size)
      const next = withCells(
        [
          ...current.widgets,
          {
            id,
            type,
            options: clone(options),
            layout: { ...layout, lg: lg[id]! },
            ...(pinned ? { pinned } : {}),
            ...(store ? { store: clone(store) } : {}),
          },
        ],
        'lg',
        lg,
      )
      current.widgets = refreshDerived(next, current.custom, hints(next))
    })
    return id
  }

  /** The point to come back to: the length of the undo history now. */
  function mark(): number {
    return history.value.length
  }

  /** Puts the draft back as it was at `point`, and forgets every step since. */
  function rollback(point: number) {
    const snapshot = history.value[point]
    if (!snapshot) return
    draft.value = snapshot
    history.value = history.value.slice(0, point)
  }

  /** Makes every step since `point` one step, so a single Undo takes it all back. */
  function squash(point: number) {
    history.value = history.value.slice(0, point + 1)
  }

  function remove(id: string) {
    mutate((current) => {
      let rest = current.widgets.filter((widget) => widget.id !== id)
      for (const breakpoint of ['lg', ...current.custom] as Breakpoint[]) {
        rest = withCells(rest, breakpoint, compact(cellsOf(rest, breakpoint)))
      }
      current.widgets = refreshDerived(rest, current.custom, hints(rest))
    })
  }

  function setOptions(id: string, options: Options) {
    mutate((current) => {
      current.widgets = current.widgets.map((widget) =>
        widget.id === id ? { ...widget, options: clone(options) } : widget,
      )
    })
  }

  /** Applies a layout the grid computed after a drag or resize on `breakpoint`. */
  function commitCells(breakpoint: Breakpoint, cells: CellMap) {
    mutate((current) => {
      current.widgets = withCells(current.widgets, breakpoint, cells)
      if (breakpoint !== 'lg' && !current.custom.includes(breakpoint)) {
        current.custom = [...current.custom, breakpoint]
      }
      current.widgets = refreshDerived(
        current.widgets,
        current.custom,
        hints(current.widgets),
      )
    })
  }

  function moveWidget(
    breakpoint: Breakpoint,
    id: string,
    dx: number,
    dy: number,
  ) {
    if (!draft.value) return
    const cells = cellsOf(draft.value.widgets, breakpoint)
    commitCells(
      breakpoint,
      moveBy(cells, id, dx, dy, breakpoints[breakpoint].cols),
    )
  }

  function resizeWidget(
    breakpoint: Breakpoint,
    id: string,
    dw: number,
    dh: number,
  ) {
    if (!draft.value) return
    const widget = draft.value.widgets.find((entry) => entry.id === id)
    const manifest = widget && manifestById(widget.type)
    if (!manifest) return
    const limits = {
      min:
        breakpoint === 'lg'
          ? manifest.minSize
          : { w: 1, h: manifest.minSize.h },
      max: manifest.maxSize,
    }
    const cells = cellsOf(draft.value.widgets, breakpoint)
    commitCells(
      breakpoint,
      resizeBy(cells, id, dw, dh, breakpoints[breakpoint].cols, limits),
    )
  }

  /** Reading position on a stacked breakpoint, from the list. */
  function reorderWidget(breakpoint: Breakpoint, id: string, to: number) {
    if (!draft.value) return
    const cells = cellsOf(draft.value.widgets, breakpoint)
    commitCells(
      breakpoint,
      reorder(cells, id, to, breakpoints[breakpoint].cols),
    )
  }

  function setWidth(id: string, w: 1 | 2) {
    if (!draft.value) return
    commitCells(
      'xs',
      setStackedWidth(cellsOf(draft.value.widgets, 'xs'), id, w),
    )
  }

  function resetToDefault() {
    mutate((current) => {
      current.widgets = defaults()
      current.custom = []
    })
  }

  /**
   * Edits the standard dashboard in place of what is stored, which may be empty or unreadable. A
   * save then replaces the stored document, over the version that was read.
   */
  function startFromDefault() {
    if (!saved.value || status.value === 'unsupported') return
    status.value = 'ready'
    startEdit()
    resetToDefault()
  }

  async function save(): Promise<boolean> {
    if (!draft.value || !saved.value) return false
    if (draft.value.widgets.length > MAX_WIDGETS) {
      failure.value = 'too-many'
      return false
    }
    const next = serialize(draft.value.widgets, draft.value.custom)
    if (documentBytes(next) > MAX_DOCUMENT_BYTES) {
      failure.value = 'too-large'
      return false
    }
    saving.value = true
    failure.value = null
    try {
      const written = await iam.putData(
        NAMESPACE,
        next as unknown as Record<string, unknown>,
        version.value ? { ifMatch: version.value } : { create: true },
      )
      version.value = written.version
      saved.value = next
      usingDefault.value = false
      draft.value = null
      history.value = []
      return true
    } catch (error) {
      failure.value = failureOf(error)
      return false
    } finally {
      saving.value = false
    }
  }

  /**
   * After a conflict: the person keeps their changes and the next save replaces the other
   * version, so it is read again to learn its version.
   */
  async function keepMine() {
    try {
      const stored = await iam.getData(NAMESPACE)
      version.value = stored?.version
      failure.value = null
    } catch {
      failure.value = 'error'
    }
  }

  /** Adds a widget and saves in one go, for a pin; another tab's change is merged by reading again once. */
  async function addAndSave(
    type: string,
    options: Options,
    pinned?: Pinned,
  ): Promise<boolean> {
    for (let attempt = 0; attempt < 2; attempt++) {
      startEdit()
      if (!add(type, options, { pinned })) return false
      if (await save()) return true
      if (failure.value !== 'conflict') return false
      await load()
      if (status.value !== 'ready') return false
    }
    return false
  }

  return reactive({
    status,
    saved,
    usingDefault,
    draft,
    saving,
    failure,
    editing,
    widgets,
    custom,
    canUndo,
    dirty,
    isEmpty,
    full,
    over,
    load,
    startEdit,
    cancel,
    add,
    mark,
    rollback,
    squash,
    remove,
    setOptions,
    commitCells,
    moveWidget,
    resizeWidget,
    reorderWidget,
    setWidth,
    resetToDefault,
    startFromDefault,
    save,
    undo,
    keepMine,
    addAndSave,
  })
}

function failureOf(error: unknown): SaveFailure {
  if (error instanceof IamError) {
    if (error.status === 412) return 'conflict'
    if (error.status === 413) return 'too-large'
  }
  return 'error'
}

export type Dashboard = ReturnType<typeof useDashboard>
