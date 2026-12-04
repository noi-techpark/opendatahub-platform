<script setup lang="ts">
import { Panel } from 'opendatahub-vue-design'
import {
  changelogListPath,
  subjectKey,
  type ChangelogFilters,
} from '@opendatahub/catalog-ui'
import { useChangelog } from '@opendatahub/catalog-ui/vue'
import { ChangelogFeed } from '@opendatahub/catalog-ui/vue/changelog'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'

/** The last changes of a dataset (with its distributions) or a distribution, with a link to all of them. */
const props = defineProps<{ type: 'dataset' | 'distribution'; id: string }>()

const { t } = useMessages()
const { lang } = useContentLanguage()

const filters = computed<ChangelogFilters>(() => ({
  subjects: [subjectKey(props)],
  kinds: [],
  severities: [],
}))
const changelog = useChangelog(filters, 1, 3)
const entries = computed(() => changelog.data.value?.items ?? [])
// Nothing about the subject means no panel at all; a failed read keeps it, to try again.
const shown = computed(
  () => entries.value.length > 0 || changelog.isError.value,
)
const state = computed(() =>
  changelog.data.value
    ? 'ready'
    : changelog.isError.value
      ? 'error'
      : 'loading',
)
</script>

<template>
  <Panel
    v-if="shown"
    :title="t('discovery.changelog.recentChanges')"
    :heading-level="2"
  >
    <ChangelogFeed
      :entries="entries"
      :lang="lang"
      :state="state"
      :more-href="changelogListPath(filters)"
      :more-label="
        type === 'dataset'
          ? t('discovery.changelog.allForDataset')
          : t('discovery.changelog.allForDistribution')
      "
      @retry="changelog.refetch()"
    />
  </Panel>
</template>
