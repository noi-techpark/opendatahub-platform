<script setup lang="ts">
import { Button, EmptyState, container } from 'opendatahub-vue-design'
import { accessPlanOf, isNotFound, localized } from '@opendatahub/catalog-ui'
import { useDataset, useDistribution } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import QueryState from '../components/QueryState.vue'
import RequestAccessPage from '../components/request/RequestAccessPage.vue'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { usePageTitle } from '../composables/use-page-title.ts'

const { t } = useMessages()
const { lang } = useContentLanguage()
const route = useRoute()

const id = computed(() => String(route.params.id))
const distribution = useDistribution(id)
const datasetId = computed(() => distribution.data.value?.datasetId ?? '')
const dataset = useDataset(
  datasetId,
  computed(() => datasetId.value !== ''),
)

const item = computed(() => distribution.data.value)
const missing = computed(() => isNotFound(distribution.error.value))
const title = computed(() =>
  item.value ? localized(item.value.detail, lang.value).title : '',
)
usePageTitle(() => (title.value ? t('discovery.request.title') : undefined))

const base = computed(() => `/distributions/${encodeURIComponent(id.value)}`)
// A link from one provider's row asks for that provider's data only.
const provider = computed(() =>
  typeof route.query.provider === 'string' ? route.query.provider : undefined,
)
const datasetHref = computed(
  () => `/datasets/${encodeURIComponent(datasetId.value)}`,
)
const datasetTitle = computed(() =>
  dataset.data.value
    ? localized(dataset.data.value.detail, lang.value).title
    : datasetId.value,
)
const plan = computed(() =>
  accessPlanOf(item.value ? [item.value] : [], provider.value),
)
</script>

<template>
  <div :class="[container, 'py-6 sm:py-8']">
    <EmptyState v-if="missing">
      <p class="text-heading font-bold">
        {{ t('discovery.distribution.notFoundTitle') }}
      </p>
      <p>{{ t('discovery.distribution.notFoundBody') }}</p>
      <template #action>
        <Button href="/">{{ t('discovery.notFound.back') }}</Button>
      </template>
    </EmptyState>
    <QueryState
      v-else-if="!item"
      :loading="distribution.isPending.value"
      :error="distribution.error.value"
      @retry="distribution.refetch()"
    />
    <RequestAccessPage
      v-else
      :title="title"
      :trail="[
        { label: t('shell.nav.datasets'), href: '/' },
        { label: datasetTitle, href: datasetHref },
        { label: title, href: base },
      ]"
      :back-href="base"
      :what="title"
      :dataset="{ id: datasetId, title: datasetTitle }"
      :distribution="{ id: item.id, title }"
      :plan="plan"
    />
  </div>
</template>
