<script setup lang="ts">
import { Button, EmptyState, Panel, Tag } from 'opendatahub-vue-design'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { RouterLink } from 'vue-router'
import { natureKeys, natureTones, standardKeys } from '../../catalog/labels.ts'
import { localized } from '../../catalog/text.ts'
import ListPage from '../../components/ListPage.vue'
import QueryState from '../../components/QueryState.vue'
import { useTools } from '../../composables/use-catalog.ts'

const { t } = useMessages()
const { current } = useLocale()
const area = 'backoffice.catalog.tools'
const tools = useTools()
</script>

<template>
  <ListPage :title="t(`${area}.title`)" :description="t(`${area}.description`)">
    <template #actions>
      <Button variant="primary" href="/catalog/tools/new">{{
        t(`${area}.new`)
      }}</Button>
    </template>
    <QueryState
      :loading="tools.isPending.value"
      :error="tools.error.value"
      @retry="tools.refetch()"
    >
      <EmptyState v-if="!tools.data.value?.length">{{
        t(`${area}.empty`)
      }}</EmptyState>
      <ul v-else class="grid gap-4 md:grid-cols-2">
        <li v-for="tool in tools.data.value" :key="tool.id">
          <Panel>
            <div class="flex gap-3">
              <img :src="tool.icon" alt="" class="size-8 shrink-0" />
              <div class="flex min-w-0 flex-col gap-2">
                <RouterLink
                  :to="`/catalog/tools/${encodeURIComponent(tool.id)}`"
                  class="text-title-sm underline"
                >
                  {{ localized(tool.detail, current).title }}
                </RouterLink>
                <span class="text-caption text-ink-muted break-all font-mono">
                  {{ tool.urlTemplate }}
                </span>
                <span class="flex flex-wrap gap-1">
                  <Tag
                    v-for="standard in tool.appliesTo.standards"
                    :key="standard"
                    tone="dark"
                  >
                    {{ t(standardKeys[standard]) }}
                  </Tag>
                  <Tag v-if="!tool.appliesTo.standards.length" tone="outline">
                    {{ t(`${area}.anyStandard`) }}
                  </Tag>
                  <Tag
                    v-for="nature in tool.appliesTo.natures"
                    :key="nature"
                    :tone="natureTones[nature]"
                  >
                    {{ t(natureKeys[nature]) }}
                  </Tag>
                  <Tag v-if="!tool.appliesTo.natures.length" tone="outline">
                    {{ t(`${area}.anyNature`) }}
                  </Tag>
                  <Tag v-if="tool.appliesTo.entities?.length" tone="outline">
                    {{
                      t(`${area}.entityCount`, {
                        count: tool.appliesTo.entities.length,
                      })
                    }}
                  </Tag>
                </span>
              </div>
            </div>
          </Panel>
        </li>
      </ul>
    </QueryState>
  </ListPage>
</template>
