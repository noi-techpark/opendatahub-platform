import type { Fields, UrlSchema } from 'opendatahub-vue-design/url-state'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { effectScope, nextTick, onScopeDispose, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { LocationQuery } from 'vue-router'

/** Whether the query holds parameters under the prefix of a widget's id (`<id>.layers`, `<id>.map`, ...). */
export const hasWidgetParams = (query: LocationQuery, id: string) =>
  Object.keys(query).some((name) => name.startsWith(`${id}.`))

/**
 * A widget that leaves the page (removed, or a draft added in edit mode and cancelled) takes its
 * parameters out of the address, so they are not kept by every later write nor shared in a link.
 * Widgets that were never on the page are left alone: a link may name widgets of someone else.
 * The parameters go through the module's own writer, so they queue behind the writes of the other
 * widgets instead of racing them; a write already on its way can still bring them back, so every
 * navigation is cleaned again while the widget is away. Undo or Cancel that brings a widget back
 * does not bring its parameters back: it returns at the view it was saved with.
 */
export function useWidgetUrlCleanup<F extends Fields>(
  ids: () => string[],
  schemaOf: (id: string) => UrlSchema<F>,
) {
  const router = useRouter()
  const route = useRoute()
  const away = new Set<string>()

  function clean(id: string) {
    if (!hasWidgetParams(route.query, id)) return
    const scope = effectScope()
    const url = scope.run(() => useUrlState(schemaOf(id), { router }))!
    url.set(url.schema.defaults(), { history: 'replace' })
    url.flush()
    scope.stop()
  }

  watch(ids, async (now, before) => {
    for (const id of now) away.delete(id)
    const gone = before.filter((id) => !now.includes(id))
    gone.forEach((id) => away.add(id))
    if (!gone.length) return
    // After the removed widget's own address state has been flushed on unmount.
    await nextTick()
    gone.forEach(clean)
  })

  onScopeDispose(
    router.afterEach(() => {
      away.forEach(clean)
    }),
  )
}
