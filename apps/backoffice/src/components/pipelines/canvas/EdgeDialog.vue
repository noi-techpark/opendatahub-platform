<script setup lang="ts">
import { Alert, Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { describeReason, referencesOf } from './connect.ts'
import type { CanvasEdge } from './types.ts'

const props = defineProps<{ edge: CanvasEdge | null; error: string }>()
const emit = defineEmits<{
  // Everything that makes the target depend on the source goes.
  clear: []
  // Only the `after` entry goes; the references stay.
  keep: []
}>()

const { t } = useMessages()
const shown = ref(false)
const references = computed(() => (props.edge ? referencesOf(props.edge) : []))
const title = computed(() =>
  props.edge
    ? t('backoffice.pipelines.canvas.edge.removeTitle', {
        from: props.edge.from,
        to: props.edge.to,
      })
    : '',
)

function open() {
  shown.value = true
}

function close() {
  shown.value = false
}

defineExpose({ open, close })
</script>

<template>
  <Modal
    v-model:open="shown"
    size="sm"
    :title="title"
    :close-label="t('common.close')"
  >
    <div v-if="edge" class="flex flex-col gap-4" data-testid="edge-dialog">
      <p class="text-body-sm">
        {{
          t(
            references.length === 1
              ? 'backoffice.pipelines.canvas.edge.usesOne'
              : 'backoffice.pipelines.canvas.edge.uses',
            { to: edge.to, from: edge.from, count: references.length },
          )
        }}
      </p>
      <ul class="text-body-sm m-0 list-disc pl-5" data-testid="edge-references">
        <li v-for="reason in references" :key="reason.path">
          {{ describeReason(t, reason) }}
          <span class="text-ink-muted text-caption font-mono">{{
            reason.path
          }}</span>
        </li>
      </ul>
      <Alert v-if="error" tone="danger" data-testid="edge-error">
        {{ error }}
      </Alert>
    </div>
    <template #footer>
      <Button @click="close">
        {{ t('backoffice.pipelines.canvas.edge.keepConnection') }}
      </Button>
      <Button v-if="edge?.waits" data-testid="edge-keep" @click="emit('keep')">
        {{ t('backoffice.pipelines.canvas.edge.keepReferences') }}
      </Button>
      <Button variant="danger" data-testid="edge-clear" @click="emit('clear')">
        {{ t('backoffice.pipelines.canvas.edge.clear') }}
      </Button>
    </template>
  </Modal>
</template>
