<script setup lang="ts">
import { Alert, Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, useId, watch } from 'vue'
import SelectField from '../../form/SelectField.vue'
import { TRIGGER_ID } from './model.ts'
import type { CanvasEdge, CanvasModel } from './types.ts'

const props = defineProps<{
  model: CanvasModel
  stepId: string
  error: string
}>()
const emit = defineEmits<{
  // `from` is the step that goes first, `to` the one that waits for it.
  connect: [from: string, to: string]
  disconnect: [edge: CanvasEdge]
}>()

const { t } = useMessages()
const shown = ref(false)
const id = useId()
const direction = ref<'after' | 'before'>('after')
const other = ref('')

const others = computed(() =>
  props.model.nodes.filter((candidate) => candidate.id !== props.stepId),
)
const options = computed(() =>
  others.value.map((item) => ({ value: item.id, label: item.id })),
)
const touching = computed(() =>
  props.model.edges.filter(
    (edge) =>
      edge.relation !== 'trigger' &&
      (edge.from === props.stepId || edge.to === props.stepId),
  ),
)

watch(
  () => props.stepId,
  () => {
    direction.value = 'after'
    other.value = others.value[0]?.id ?? ''
  },
  { immediate: true },
)

function describe(edge: CanvasEdge) {
  return t('backoffice.pipelines.canvas.connect.waits', {
    to: edge.to,
    from: edge.from,
  })
}

function submit() {
  if (!other.value || other.value === TRIGGER_ID) {
    return
  }
  if (direction.value === 'after') {
    emit('connect', props.stepId, other.value)
  } else {
    emit('connect', other.value, props.stepId)
  }
}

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
    :title="t('backoffice.pipelines.canvas.connect.title', { step: stepId })"
    :close-label="t('common.close')"
  >
    <div class="flex flex-col gap-4" data-testid="connect-dialog">
      <p class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.canvas.connect.help') }}
      </p>
      <form
        :id="`${id}-form`"
        class="flex flex-col gap-3"
        novalidate
        @submit.prevent="submit"
      >
        <fieldset class="flex flex-col gap-1">
          <legend class="text-body-sm font-bold">
            {{ t('backoffice.pipelines.canvas.connect.direction') }}
          </legend>
          <label class="inline-flex items-center gap-2">
            <input
              v-model="direction"
              type="radio"
              value="after"
              class="accent-accent"
            />
            {{
              t('backoffice.pipelines.canvas.connect.anotherWaits', {
                step: stepId,
              })
            }}
          </label>
          <label class="inline-flex items-center gap-2">
            <input
              v-model="direction"
              type="radio"
              value="before"
              class="accent-accent"
            />
            {{
              t('backoffice.pipelines.canvas.connect.waitsForAnother', {
                step: stepId,
              })
            }}
          </label>
        </fieldset>
        <SelectField
          v-model="other"
          :label="t('backoffice.pipelines.canvas.connect.other')"
          :options="options"
        />
        <Alert v-if="error" tone="danger" data-testid="connect-error">
          {{ error }}
        </Alert>
        <div>
          <Button type="submit" variant="primary" size="sm" :disabled="!other">
            {{ t('backoffice.pipelines.canvas.connect.submit') }}
          </Button>
        </div>
      </form>
      <section :aria-labelledby="`${id}-existing`" class="flex flex-col gap-2">
        <h3 :id="`${id}-existing`" class="text-body font-bold">
          {{ t('backoffice.pipelines.canvas.connect.existing') }}
        </h3>
        <p v-if="!touching.length" class="text-ink-muted text-body-sm">
          {{ t('backoffice.pipelines.canvas.connect.none') }}
        </p>
        <ul v-else class="text-body-sm m-0 flex list-none flex-col gap-1 p-0">
          <li
            v-for="edge in touching"
            :key="edge.id"
            class="flex flex-wrap items-center gap-2"
          >
            <span>{{ describe(edge) }}</span>
            <Button size="xs" @click="emit('disconnect', edge)">
              {{ t('backoffice.pipelines.canvas.connect.disconnect')
              }}<span class="sr-only">{{ ` ${describe(edge)}` }}</span>
            </Button>
          </li>
        </ul>
      </section>
    </div>
    <template #footer>
      <Button @click="close">
        {{ t('backoffice.pipelines.canvas.connect.done') }}
      </Button>
    </template>
  </Modal>
</template>
