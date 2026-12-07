<script setup lang="ts">
import { Button, EmptyState, Panel } from 'opendatahub-vue-design'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { RouterLink } from 'vue-router'
import { localized } from '../../catalog/text.ts'
import ListPage from '../../components/ListPage.vue'
import QueryState from '../../components/QueryState.vue'
import { useDataServices } from '../../composables/use-catalog.ts'

const { t } = useMessages()
const { current } = useLocale()
const area = 'backoffice.catalog.dataServices'
const services = useDataServices()
</script>

<template>
  <ListPage :title="t(`${area}.title`)" :description="t(`${area}.description`)">
    <template #actions>
      <Button variant="primary" href="/catalog/data-services/new">
        {{ t(`${area}.new`) }}
      </Button>
    </template>
    <QueryState
      :loading="services.isPending.value"
      :error="services.error.value"
      @retry="services.refetch()"
    >
      <EmptyState v-if="!services.data.value?.length">{{
        t(`${area}.empty`)
      }}</EmptyState>
      <ul v-else class="grid gap-4 md:grid-cols-2">
        <li v-for="service in services.data.value" :key="service.id">
          <Panel>
            <div class="flex flex-col gap-2">
              <RouterLink
                :to="`/catalog/data-services/${encodeURIComponent(service.id)}`"
                class="text-title-sm underline"
              >
                {{ localized(service.detail, current).title }}
              </RouterLink>
              <span class="text-caption text-ink-muted break-all font-mono">
                {{ service.endpointURL }}
              </span>
              <span class="text-body-sm text-ink-muted">
                {{
                  t(`${area}.serves`, {
                    count: service.servesCollections.length,
                  })
                }}
              </span>
            </div>
          </Panel>
        </li>
      </ul>
    </QueryState>
  </ListPage>
</template>
