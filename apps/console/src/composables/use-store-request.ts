import { computed, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeWidgetManifest } from '../dashboard/manifests.ts'
import { optionsFromLink } from '../dashboard/store-options.ts'
import type { StoreFailure, StoreWidget } from '../dashboard/store-api.ts'
import { parseStoreLink, STORE_LINK_PATH } from '../dashboard/store-link.ts'
import type { StoreLinkFailure, StoreRequest } from '../dashboard/store-link.ts'
import type { AddFlow } from './use-add-flow.ts'
import type { Dashboard } from './use-dashboard.ts'
import type { StoreNoticeState } from './use-store-gate.ts'
import { useStoreLookup } from './use-store-lookup.ts'

/** Why the dashboard did not take a confirmed widget. */
export type StoreRefusal = 'full' | 'unavailable'

export type StoreRequestState =
  | { name: 'none' }
  /**
   * The store gate keeps the link out (docs/adr/0001): the deployment's switch is off, the person's
   * opt-in is being read or could not be, or they have not opted in. Nothing is read from the store;
   * `link` is opened again once they do.
   */
  | { name: 'gated'; gate: Exclude<StoreNoticeState, 'checking'>; link: string }
  /** The person's opt-in is still being read. */
  | { name: 'checking' }
  /** Nothing is read from the store before the person is signed in; the link is kept. */
  | { name: 'signed-out' }
  | { name: 'invalid'; failure: StoreLinkFailure }
  | { name: 'loading'; request: StoreRequest }
  | {
      name: 'failed'
      request: StoreRequest
      failure: StoreFailure
      /** The operator's reason for a `blocked` version. */
      reason?: string
    }
  | {
      name: 'confirm'
      request: StoreRequest
      widget: StoreWidget
      refusal?: StoreRefusal
    }

/**
 * An "Add to console" link of the webcomponent store (`/add`): with the switch off it is refused;
 * with it on, the person signed in and opted in, the version it names is looked up in the store, and
 * the person confirms before anything reaches the dashboard. A later link replaces an earlier one. The
 * link's options are the only thing taken from it.
 */
export function useStoreRequest(
  flow: AddFlow,
  dash: Pick<Dashboard, 'editing' | 'full' | 'cancel'>,
  signedIn: () => boolean,
) {
  const route = useRoute()
  const router = useRouter()
  const store = useStoreLookup()
  const state = shallowRef<StoreRequestState>({ name: 'none' })
  // Each read is numbered, so the answer of a link that was replaced is dropped.
  let reads = 0

  const active = computed(() => state.value.name !== 'none')

  async function read() {
    const ticket = ++reads
    const gate = store.gate.state.value
    // The operator's refusal stands whoever asks; the person's choice is read once signed in.
    if (gate === 'off') {
      state.value = { name: 'gated', gate, link: route.fullPath }
      return
    }
    if (!signedIn()) {
      state.value = { name: 'signed-out' }
      return
    }
    if (gate === 'checking') {
      state.value = { name: 'checking' }
      return
    }
    if (gate !== 'on') {
      state.value = { name: 'gated', gate, link: route.fullPath }
      return
    }
    const parsed = parseStoreLink(route.query)
    if (!parsed.ok) {
      state.value = { name: 'invalid', failure: parsed.failure }
      return
    }
    const request = parsed.request
    state.value = { name: 'loading', request }
    const result = await store.lookup(request.id, request.version)
    if (ticket !== reads) return
    state.value = result.ok
      ? { name: 'confirm', request, widget: result.widget }
      : {
          name: 'failed',
          request,
          failure: result.failure,
          ...(result.reason ? { reason: result.reason } : {}),
        }
  }

  /** Leaves `/add`, so a reload does not ask again. */
  function leave() {
    reads += 1
    state.value = { name: 'none' }
    void router.replace('/')
  }

  /**
   * After the person trusted the version: the add flow opens with it, filled in from the link. When
   * the dashboard cannot take it, the dialog stays and says why.
   */
  function accept(): string | null {
    const current = state.value
    if (current.name !== 'confirm') return null
    const wasEditing = dash.editing
    flow.start()
    const id = flow.choose(storeWidgetManifest, {
      store: current.widget,
      options: optionsFromLink(current.widget.options, current.request.options),
    })
    if (!id) {
      flow.close()
      if (!wasEditing) dash.cancel()
      state.value = { ...current, refusal: dash.full ? 'full' : 'unavailable' }
      return null
    }
    leave()
    return id
  }

  watch(
    [
      () => (route.path === STORE_LINK_PATH ? route.fullPath : undefined),
      signedIn,
      store.gate.state,
    ],
    ([link]) => {
      if (link) void read()
    },
    { immediate: true },
  )

  return {
    state,
    active,
    accept,
    leave,
    retry: store.gate.retry,
    /** The deployment's settings the confirmation names, while its switch is on. */
    settings: store.settings,
  }
}
