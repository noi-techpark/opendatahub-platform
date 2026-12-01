import { computed, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeWidgetManifest } from '../dashboard/manifests.ts'
import { optionsFromLink } from '../dashboard/store-options.ts'
import type { StoreFailure, StoreWidget } from '../dashboard/store-api.ts'
import { parseStoreLink, STORE_LINK_PATH } from '../dashboard/store-link.ts'
import type { StoreLinkFailure, StoreRequest } from '../dashboard/store-link.ts'
import type { AddFlow } from './use-add-flow.ts'
import { useStoreLookup } from './use-store-lookup.ts'

export type StoreRequestState =
  | { name: 'none' }
  /** Store widgets are off: the link is refused before anything is read. */
  | { name: 'refused' }
  | { name: 'invalid'; failure: StoreLinkFailure }
  | { name: 'loading'; request: StoreRequest }
  | { name: 'failed'; request: StoreRequest; failure: StoreFailure }
  | { name: 'confirm'; request: StoreRequest; widget: StoreWidget }

/**
 * An "Add to console" link of the webcomponent store (`/add`), read once: with the switch off it
 * is refused; with it on, the version it names is looked up in the store, and the person confirms
 * before anything reaches the dashboard. The link's options are the only thing taken from it.
 */
export function useStoreRequest(flow: AddFlow) {
  const route = useRoute()
  const router = useRouter()
  const store = useStoreLookup()
  const state = shallowRef<StoreRequestState>({ name: 'none' })

  const active = computed(() => state.value.name !== 'none')

  async function read() {
    if (!store.enabled.value) {
      state.value = { name: 'refused' }
      return
    }
    const parsed = parseStoreLink(
      new URLSearchParams(route.fullPath.split('?')[1] ?? ''),
    )
    if (!parsed.ok) {
      state.value = { name: 'invalid', failure: parsed.failure }
      return
    }
    const request = parsed.request
    state.value = { name: 'loading', request }
    const result = await store.lookup(request.id, request.version)
    if (state.value.name !== 'loading') return
    state.value = result.ok
      ? { name: 'confirm', request, widget: result.widget }
      : { name: 'failed', request, failure: result.failure }
  }

  /** Leaves `/add`, so a reload does not ask again. */
  function leave() {
    state.value = { name: 'none' }
    void router.replace('/')
  }

  /** After the person trusted the version: the add flow opens with it, filled in from the link. */
  function accept(): string | null {
    const current = state.value
    if (current.name !== 'confirm') return null
    leave()
    flow.start()
    return flow.choose(storeWidgetManifest, {
      store: current.widget,
      options: optionsFromLink(current.widget.options, current.request.options),
    })
  }

  watch(
    () => route.path === STORE_LINK_PATH,
    (arrived) => {
      if (arrived) void read()
    },
    { immediate: true },
  )

  return { state, active, accept, leave }
}
