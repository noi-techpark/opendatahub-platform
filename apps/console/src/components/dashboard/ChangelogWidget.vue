<script setup lang="ts">
import { createCatalogClient } from '@opendatahub/api'
import type { Options } from '@opendatahub/widgets/core'
import {
  ChangelogFeed,
  discoveryLinks,
  provideChangelogLinks,
  useChangelogFeed,
} from '@opendatahub/catalog-ui/vue/changelog'
import { computed } from 'vue'
import { useAppContext } from '../../context.ts'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'
import { changelogPrefilters } from '../../dashboard/changelog.ts'

const props = defineProps<{ options: Options }>()

const { config } = useAppContext()
const environment = useWidgetEnvironment()
// The changelog is public: the widget reads it anonymously, without the person's token.
const client = createCatalogClient(config)
const links = discoveryLinks(config.appUrls.discovery)
provideChangelogLinks(links)

const prefilters = computed(() => changelogPrefilters(props.options))
const feed = useChangelogFeed(
  client,
  () => prefilters.value.filters,
  () => prefilters.value.limit,
)
const more = computed(() => links.list(prefilters.value.filters))
</script>

<template>
  <div class="h-full overflow-y-auto p-4">
    <ChangelogFeed
      :entries="feed.entries.value"
      :state="feed.state.value"
      :lang="environment.lang.value"
      :more-href="more"
      @retry="feed.reload"
    />
  </div>
</template>
