<script setup lang="ts">
import {
  CategoryTile,
  HeroSearch,
  SectionHeading,
  SmartLink,
  container,
  type HeroTopic,
} from '@odh/design-system'
import { categoryValues } from '@opendatahub/api'
import { topicQueries, type TopicKey } from '@opendatahub/catalog-ui'
import { useDatasetOverview } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { useLabels } from '../composables/use-labels.ts'

const { t } = useMessages()
const router = useRouter()
const { number } = useContentLanguage()
const labels = useLabels()
const overview = useDatasetOverview()
const query = ref('')

const topics = computed<HeroTopic[]>(() =>
  Object.entries(topicQueries).map(([key, q]) => ({
    label: t(`discovery.home.topics.${key as TopicKey}`),
    href: `/datasets?${new URLSearchParams({ q })}`,
  })),
)

const description = computed(() =>
  overview.data.value === undefined
    ? t('discovery.home.descriptionNoCount')
    : t('discovery.home.description', {
        count: number(overview.data.value.total),
      }),
)

const domains = computed(() =>
  categoryValues.map((category) => ({
    category,
    title: labels.category(category),
    href: `/datasets?category=${category}`,
    count: overview.data.value?.facets.category.find(
      (facet) => facet.value === category,
    )?.count,
  })),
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
  <div
    :class="[container, 'flex flex-col gap-16 py-12 md:gap-[72px] md:py-16']"
  >
    <section aria-labelledby="domains">
      <SectionHeading heading-id="domains" :title="t('discovery.home.domains')">
        <template #action>
          <SmartLink href="/datasets" class="hover:underline">
            {{ t('discovery.home.allDatasets') }} →
          </SmartLink>
        </template>
      </SectionHeading>
      <ul class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <li v-for="domain in domains" :key="domain.category">
          <CategoryTile
            :title="domain.title"
            :href="domain.href"
            :count-label="
              domain.count === undefined
                ? undefined
                : domain.count === 1
                  ? t('discovery.search.countOne')
                  : t('discovery.home.domainCount', {
                      count: number(domain.count),
                    })
            "
          />
        </li>
      </ul>
    </section>
  </div>
</template>
