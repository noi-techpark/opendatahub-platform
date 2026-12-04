<script setup lang="ts">
import { Alert, SmartLink, focusRing } from 'opendatahub-vue-design'
import {
  localDate,
  upcomingBreaking,
  type ChangelogFilters,
} from '@opendatahub/catalog-ui'
import { useChangelog } from '@opendatahub/catalog-ui/vue'
import { useChangelogLinks } from '@opendatahub/catalog-ui/vue/changelog'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'

/** A warning for the first breaking change of a collection that has not taken effect yet. */
const props = defineProps<{ collectionId: string }>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const links = useChangelogLinks()

const filters = computed<ChangelogFilters>(() => ({
  subjects: [`collection:${props.collectionId}`],
  kinds: [],
  severities: ['breaking'],
}))
const breaking = useChangelog(filters, 1, 20)
const upcoming = computed(() =>
  upcomingBreaking(breaking.data.value?.items ?? [], new Date()),
)
const date = computed(
  () => localDate(upcoming.value?.effectiveAt, lang.value)?.text ?? '',
)
</script>

<template>
  <Alert
    v-if="upcoming"
    tone="warning"
    :title="t('discovery.changelog.upcoming', { date })"
  >
    {{ t('discovery.changelog.upcomingBody') }}
    <SmartLink
      :href="links.entry(upcoming.id)"
      :class="['font-semibold underline', focusRing]"
      >{{ t('changelog.entry.open') }}</SmartLink
    >
  </Alert>
</template>
