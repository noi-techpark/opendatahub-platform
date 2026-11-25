import { onScopeDispose, shallowRef, watchEffect } from 'vue'

const title = shallowRef('')

/** What the current page calls itself; the app frame puts it in the document title. */
export const pageTitle = title

export function usePageTitle(name: () => string | undefined) {
  watchEffect(() => {
    title.value = name() ?? ''
  })
  onScopeDispose(() => {
    title.value = ''
  })
}
