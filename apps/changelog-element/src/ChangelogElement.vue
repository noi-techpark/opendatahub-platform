<script setup lang="ts">
import { createCatalogClient } from '@opendatahub/api'
import {
  ChangelogFeed,
  discoveryLinks,
  provideChangelogLinks,
  useChangelogFeed,
} from '@opendatahub/catalog-ui/vue/changelog'
import { computed, onBeforeUnmount, onMounted, ref, useHost } from 'vue'
import {
  apiUrlOf,
  filtersOf,
  languageOf,
  limitOf,
  type ChangelogAttributes,
} from './attributes.ts'
import { defaultApiUrl, defaultDiscoveryUrl } from './build-defaults.ts'

const props = defineProps<ChangelogAttributes>()

const host = useHost()
const links = discoveryLinks(defaultDiscoveryUrl)
provideChangelogLinks(links)

// The page's language, followed when it changes; the element's own `lang` comes as a prop.
const pageLanguage = ref<string | null>(null)
function readLanguage() {
  pageLanguage.value =
    host?.parentElement?.closest('[lang]')?.getAttribute('lang') ?? null
}
const watcher = new MutationObserver(readLanguage)
onMounted(() => {
  readLanguage()
  watcher.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['lang'],
    subtree: true,
  })
})
onBeforeUnmount(() => watcher.disconnect())

const language = computed(() => languageOf(props.lang, pageLanguage.value))
const filters = computed(() => filtersOf(props))
const limit = computed(() => limitOf(props.limit))
const client = computed(() =>
  createCatalogClient({
    catalogApiUrl: apiUrlOf(props.apiOrigin, defaultApiUrl),
  }),
)
const feed = useChangelogFeed(client, filters, limit)
const more = computed(() => links.list(filters.value))
</script>

<template>
  <div class="text-ink" :lang="language">
    <ChangelogFeed
      :entries="feed.entries.value"
      :state="feed.state.value"
      :lang="language"
      expandable
      :more-href="more"
      @retry="feed.reload"
    />
  </div>
</template>
