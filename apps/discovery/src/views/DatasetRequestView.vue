<script setup lang="ts">
import { Button, EmptyState, container } from 'opendatahub-vue-design'
import { accessPlanOf, isNotFound, localized } from '@opendatahub/catalog-ui'
import { useCollection, useDataset } from '@opendatahub/catalog-ui/vue'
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
const dataset = useDataset(id)
const collectionId = computed(() => dataset.data.value?.collectionId ?? '')
const collection = useCollection(
  collectionId,
  computed(() => collectionId.value !== ''),
)

const item = computed(() => dataset.data.value)
const missing = computed(() => isNotFound(dataset.error.value))
const title = computed(() =>
  item.value ? localized(item.value.detail, lang.value).title : '',
)
usePageTitle(() => (title.value ? t('discovery.request.title') : undefined))

const base = computed(() => `/datasets/${encodeURIComponent(id.value)}`)
// A link from one provider's row asks for that provider's data only.
const provider = computed(() =>
  typeof route.query.provider === 'string' ? route.query.provider : undefined,
)
const collectionHref = computed(
  () => `/collections/${encodeURIComponent(collectionId.value)}`,
)
const collectionTitle = computed(() =>
  collection.data.value
    ? localized(collection.data.value.detail, lang.value).title
    : collectionId.value,
)
const plan = computed(() =>
  accessPlanOf(item.value ? [item.value] : [], provider.value),
)
</script>

<template>
  <div :class="[container, 'py-6 sm:py-8']">
    <EmptyState v-if="missing">
      <p class="text-heading font-bold">
        {{ t('discovery.dataset.notFoundTitle') }}
      </p>
      <p>{{ t('discovery.dataset.notFoundBody') }}</p>
      <template #action>
        <Button href="/">{{ t('discovery.notFound.back') }}</Button>
      </template>
    </EmptyState>
    <QueryState
      v-else-if="!item"
      :loading="dataset.isPending.value"
      :error="dataset.error.value"
      @retry="dataset.refetch()"
    />
    <RequestAccessPage
      v-else
      :title="title"
      :trail="[
        { label: t('shell.nav.collections'), href: '/' },
        { label: collectionTitle, href: collectionHref },
        { label: title, href: base },
      ]"
      :back-href="base"
      :what="title"
      :collection="{ id: collectionId, title: collectionTitle }"
      :dataset="{ id: item.id, title }"
      :plan="plan"
    />
  </div>
</template>
