import { onBeforeUnmount, ref } from 'vue'

/** How long a passing notice stays. */
export const NOTICE_MS = 6000

/** A short success message that goes away by itself; a newer one replaces it. */
export function useNotice() {
  const notice = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined

  function say(text: string) {
    notice.value = text
    clearTimeout(timer)
    timer = setTimeout(() => (notice.value = ''), NOTICE_MS)
  }

  onBeforeUnmount(() => clearTimeout(timer))
  return { notice, say }
}
