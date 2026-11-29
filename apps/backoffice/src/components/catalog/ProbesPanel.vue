<script setup lang="ts">
import { EmptyState, Panel } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useProbes } from '../../composables/use-admin.ts'
import QueryState from '../QueryState.vue'
import ProbesTable from './ProbesTable.vue'

const props = defineProps<{ distributionId: string }>()

const { t } = useMessages()
const area = 'backoffice.pipelines.panels.probes'

const id = computed(() => props.distributionId)
const probes = useProbes(
  id,
  computed(() => Boolean(id.value)),
)
</script>

<template>
  <div id="probes" class="scroll-mt-4">
    <Panel :title="t(`${area}.title`)">
      <div class="flex flex-col gap-4">
        <p class="text-ink-muted text-body-sm">
          {{ t(`${area}.description`) }}
        </p>
        <QueryState
          :loading="probes.isPending.value"
          :error="probes.error.value"
          @retry="probes.refetch()"
        >
          <EmptyState v-if="!probes.data.value?.length">
            {{ t(`${area}.empty`) }}
          </EmptyState>
          <ProbesTable v-else :probes="probes.data.value" />
        </QueryState>
      </div>
    </Panel>
  </div>
</template>
