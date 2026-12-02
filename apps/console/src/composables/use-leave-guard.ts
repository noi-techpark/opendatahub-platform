import type { InjectionKey } from 'vue'
import { computed, inject, onBeforeUnmount, onMounted, provide, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { Dashboard } from './use-dashboard.ts'

/** Where a held navigation goes: a route of the console, or a page outside it. */
type Destination = { route: string } | { href: string }

const leaveGuardKey: InjectionKey<(event: MouseEvent) => void> =
  Symbol('leave guard')

/**
 * Holds a navigation away from unsaved changes until the person answers, a route of the console or
 * a link out of it (`useLinkOut`), and asks the browser to warn before the page is left any other way.
 */
export function useLeaveGuard(dash: Pick<Dashboard, 'dirty' | 'cancel'>) {
  const router = useRouter()
  const target = ref<Destination>()

  onBeforeRouteLeave((to) => {
    if (!dash.dirty) return true
    target.value = { route: to.fullPath }
    return false
  })

  // A modified click opens a tab or window the person chose, which leaves the changes here.
  function holdLink(event: MouseEvent) {
    const link = event.currentTarget
    if (!dash.dirty || !(link instanceof HTMLAnchorElement)) return
    if (event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    target.value = { href: link.href }
  }
  provide(leaveGuardKey, holdLink)

  /** Drops the changes and goes where the person was going. */
  function leave() {
    const to = target.value
    dash.cancel()
    target.value = undefined
    if (!to) return
    if ('route' in to) void router.push(to.route)
    else window.location.assign(to.href)
  }

  function stay() {
    target.value = undefined
  }

  // The browser's prompt is generic, so it is only the fallback for a leave the console cannot hold.
  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (dash.dirty) event.preventDefault()
  }

  onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
  onBeforeUnmount(() =>
    window.removeEventListener('beforeunload', onBeforeUnload),
  )

  return { leaving: computed(() => target.value !== undefined), leave, stay }
}

/**
 * The click handler of a link out of the console, in the same tab: with unsaved changes it asks
 * first, through the leave guard of the page around; without a guard the link simply goes.
 */
export function useLinkOut() {
  const hold = inject(leaveGuardKey, undefined)
  return (event: MouseEvent) => hold?.(event)
}
