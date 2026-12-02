import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { Dashboard } from './use-dashboard.ts'

/**
 * Holds a navigation away from unsaved changes until the person answers, and asks the browser to
 * warn before the page itself is left.
 */
export function useLeaveGuard(dash: Pick<Dashboard, 'dirty' | 'cancel'>) {
  const router = useRouter()
  const target = ref<string>()

  onBeforeRouteLeave((to) => {
    if (!dash.dirty) return true
    target.value = to.fullPath
    return false
  })

  /** Drops the changes and goes where the person was going. */
  function leave() {
    const to = target.value
    dash.cancel()
    target.value = undefined
    if (to) void router.push(to)
  }

  function stay() {
    target.value = undefined
  }

  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (dash.dirty) event.preventDefault()
  }

  onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
  onBeforeUnmount(() =>
    window.removeEventListener('beforeunload', onBeforeUnload),
  )

  return { leaving: computed(() => target.value !== undefined), leave, stay }
}
