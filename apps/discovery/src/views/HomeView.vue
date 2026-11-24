<script setup lang="ts">
import {
  Button,
  HeroSearch,
  container,
  type HeroTopic,
} from '@odh/design-system'
import { topicQueries, type TopicKey } from '@opendatahub/catalog-ui'
import { useDatasetTotal } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useContentLanguage } from '../composables/use-content-language.ts'

const { t } = useMessages()
const router = useRouter()
const { number } = useContentLanguage()
const total = useDatasetTotal()
const query = ref('')

const topics = computed<HeroTopic[]>(() =>
  Object.entries(topicQueries).map(([key, q]) => ({
    label: t(`discovery.home.topics.${key as TopicKey}`),
    href: `/datasets?${new URLSearchParams({ q })}`,
  })),
)

const description = computed(() =>
  total.data.value === undefined
    ? t('discovery.home.descriptionNoCount')
    : t('discovery.home.description', { count: number(total.data.value) }),
)

function search(value: string) {
  const text = value.trim()
  void router.push({ path: '/datasets', query: text ? { q: text } : {} })
}
</script>

<template>
  <HeroSearch
    v-model:query="query"
    :eyebrow="`${t('shell.brand')} · ${t('discovery.home.eyebrow')}`"
    :title="t('discovery.home.title')"
    :description="description"
    :placeholder="t('discovery.home.searchPlaceholder')"
    :input-label="t('discovery.home.searchLabel')"
    :submit-label="t('discovery.home.searchSubmit')"
    :topics="topics"
    :topics-label="t('discovery.home.topicsLabel')"
    @submit="search"
  />
  <div :class="[container, 'py-10']">
    <Button variant="primary" size="lg" href="/datasets">
      {{ t('discovery.home.browseAll') }}
    </Button>
  </div>
</template>
