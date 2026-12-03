<script setup lang="ts">
import type { RailSide } from '../../ui/rail.ts'
import { X } from '@lucide/vue'
import { IconButton } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import type { AddFlow } from '../../composables/use-add-flow.ts'
import RailHeader from './RailHeader.vue'
import RailSheet from './RailSheet.vue'
import StoreBrowseCard from './StoreBrowseCard.vue'
import WidgetCatalogue from './WidgetCatalogue.vue'

defineProps<{
  flow: AddFlow
  /** The dashboard is at the widget limit. */
  full: boolean
  side: RailSide
  headingId: string
}>()

const { t } = useMessages()
</script>

<template>
  <RailSheet :side="side" :minimized="false" :labelledby="headingId">
    <template #header>
      <RailHeader :id="headingId">
        {{ t('dashboard.catalogue.title') }}
        <template #source>
          <span>{{ t('dashboard.rail.intro') }}</span>
        </template>
        <template #actions>
          <IconButton
            :label="t('dashboard.rail.close')"
            size="md"
            @click="flow.close()"
          >
            <X class="size-5" aria-hidden="true" />
          </IconButton>
        </template>
      </RailHeader>
    </template>
    <div class="flex flex-col gap-4">
      <StoreBrowseCard />
      <WidgetCatalogue
        :full="full"
        @choose="(manifest) => flow.choose(manifest)"
      />
    </div>
  </RailSheet>
</template>
