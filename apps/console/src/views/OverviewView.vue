<script setup lang="ts">
import { Button, PageHeader, container } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { useOverview } from '../composables/use-overview.ts'

const { t } = useMessages()
const overview = useOverview()
</script>

<template>
  <div :class="[container, 'flex flex-col gap-8 py-10']">
    <template v-if="overview.signedIn.value">
      <PageHeader
        :title="t('console.overview.greeting', { name: overview.name.value })"
        :description="t('console.overview.description')"
      />
      <section aria-labelledby="tools-heading" class="flex flex-col gap-4">
        <h2 id="tools-heading" class="text-title-md">
          {{ t('console.overview.tools') }}
        </h2>
        <ul v-if="overview.tools.value.length > 0" class="flex flex-wrap gap-3">
          <li v-for="tool in overview.tools.value" :key="tool.id">
            <Button :href="tool.url">{{ tool.label }}</Button>
          </li>
        </ul>
        <p
          v-else-if="overview.toolsReady.value"
          class="text-body-lg text-ink-muted"
        >
          {{ t('console.overview.noTools') }}
        </p>
      </section>
    </template>
    <PageHeader
      v-else
      :title="t('console.overview.title')"
      :description="t('console.overview.signedOut')"
    />
  </div>
</template>
