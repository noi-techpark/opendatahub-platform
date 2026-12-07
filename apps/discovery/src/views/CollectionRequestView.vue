<script setup lang="ts">
import { Button, EmptyState, container } from 'opendatahub-vue-design'
import {
  accessPlanOf,
  closedDatasets,
  isNotFound,
  localized,
} from '@opendatahub/catalog-ui'
import { useCollection } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import QueryState from '../components/QueryState.vue'
import RequestAccessPage from '../components/request/RequestAccessPage.vue'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { usePageTitle } from '../composables/use-page-title.ts'

const { t } = useMessages()
const { lang, number } = useContentLanguage()
const route = useRoute()

const id = computed(() => String(route.params.id))
const collection = useCollection(id)

const item = computed(() => collection.data.value)
const missing = computed(() => isNotFound(collection.error.value))
const title = computed(() =>
  item.value ? localized(item.value.detail, lang.value).title : '',
)
usePageTitle(() => (title.value ? t('discovery.request.title') : undefined))

const base = computed(() => `/collections/${encodeURIComponent(id.value)}`)
const closed = computed(() => closedDatasets(item.value?.datasets ?? []))
const provider = computed(() =>
  typeof route.query.provider === 'string' ? route.query.provider : undefined,
)
const plan = computed(() => accessPlanOf(closed.value, provider.value))
const what = computed(() =>
  t('discovery.request.whatMany', {
    count: number(closed.value.length),
    collection: title.value,
  }),
)
</script>

<template>
  <div :class="[container, 'py-6 sm:py-8']">
    <EmptyState v-if="missing">
      <p class="text-heading font-bold">
        {{ t('discovery.collection.notFoundTitle') }}
      </p>
      <p>{{ t('discovery.collection.notFoundBody') }}</p>
      <template #action>
        <Button href="/">{{ t('discovery.notFound.back') }}</Button>
      </template>
    </EmptyState>
    <QueryState
      v-else-if="!item"
      :loading="collection.isPending.value"
      :error="collection.error.value"
      @retry="collection.refetch()"
    />
    <RequestAccessPage
      v-else
      :title="title"
      :trail="[
        { label: t('shell.nav.collections'), href: '/' },
        { label: title, href: base },
      ]"
      :back-href="base"
      :what="what"
      :collection="{ id: item.id, title }"
      :plan="plan"
    />
  </div>
</template>
