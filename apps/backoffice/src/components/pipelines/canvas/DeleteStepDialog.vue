<script setup lang="ts">
import { Alert, Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { ref } from 'vue'
import type { DeletionWarning } from './deletion.ts'

defineProps<{ stepId: string; warning: DeletionWarning }>()
defineEmits<{ confirm: [] }>()

const { t } = useMessages()
const shown = ref(false)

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
    :title="t('backoffice.pipelines.canvas.delete.title', { step: stepId })"
    :close-label="t('common.close')"
  >
    <div class="flex flex-col gap-4" data-testid="delete-dialog">
      <Alert
        v-if="warning.references.length"
        tone="warning"
        :title="
          t(
            warning.references.length === 1
              ? 'backoffice.pipelines.canvas.delete.referencesOne'
              : 'backoffice.pipelines.canvas.delete.references',
            { count: warning.references.length },
          )
        "
        data-testid="delete-references"
      >
        <ul class="list-disc pl-5">
          <li v-for="item in warning.references" :key="item.path">
            {{
              t('backoffice.pipelines.canvas.delete.reference', {
                step: item.stepId,
                path: item.path,
              })
            }}
          </li>
        </ul>
      </Alert>
      <p v-if="warning.afters.length" class="text-ink-muted text-body-sm">
        {{
          t('backoffice.pipelines.canvas.delete.afters', {
            steps: warning.afters.join(', '),
          })
        }}
      </p>
      <p
        v-if="!warning.references.length && !warning.afters.length"
        class="text-ink-muted"
      >
        {{ t('backoffice.pipelines.canvas.delete.noReferences') }}
      </p>
    </div>
    <template #footer>
      <Button @click="close">
        {{ t('backoffice.pipelines.canvas.delete.keep') }}
      </Button>
      <Button variant="danger" @click="$emit('confirm')">
        {{ t('backoffice.pipelines.canvas.delete.confirm') }}
      </Button>
    </template>
  </Modal>
</template>
