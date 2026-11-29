import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import {
  snippetLanguageIds,
  type SnippetLanguage,
} from '@opendatahub/catalog-ui'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getDataUrl } from '../views/get-data.url.ts'

const storageKey = 'opendatahub.discovery.snippetLanguage'

function remembered(): SnippetLanguage | undefined {
  try {
    const stored = localStorage.getItem(storageKey)
    return snippetLanguageIds.find((id) => id === stored)
  } catch {
    return undefined
  }
}

/**
 * The language of the code on the API & download tab: the `view` of the link, else the last choice
 * of this browser, else curl. One value serves every code block of the page; a language chosen or
 * remembered is written to the link, and remembered, which storage may refuse.
 */
export function useSnippetLanguage() {
  const url = useUrlState(getDataUrl, { router: useRouter() })
  const choice = ref(remembered())

  // A link copied from this page shows what its sender saw, so a language that came from storage is written to it.
  onMounted(() => {
    if (choice.value && url.state.value.view === undefined) {
      url.set({ view: choice.value })
    }
  })

  return computed<SnippetLanguage>({
    get: () => url.state.value.view ?? choice.value ?? 'curl',
    set(next) {
      choice.value = next
      try {
        localStorage.setItem(storageKey, next)
      } catch {
        // The choice still holds for this page.
      }
      url.set({ view: next })
    },
  })
}
