<script setup lang="ts">
import { Button, IconButton, TextInput } from 'opendatahub-vue-design'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import {
  FlowEditError,
  MAX_STEP_NAME,
  updateStep,
  type FlowDoc,
} from '../../../flowdoc/index.ts'
import NodeIcon from '../canvas/NodeIcon.vue'
import type { CanvasNode } from '../canvas/types.ts'
import type { StepStatus } from '../../../composables/engine-types.ts'
import StepStatusTag from './StepStatusTag.vue'

const props = defineProps<{
  flow: FlowDoc
  node: CanvasNode
  status?: StepStatus
  readonly: boolean
  canTest: boolean
  testing: boolean
  testBlocked: string
  hasPrevious: boolean
  hasNext: boolean
}>()
const emit = defineEmits<{
  'update:flow': [flow: FlowDoc]
  test: []
  previous: []
  next: []
  close: []
}>()

const { t } = useMessages()
const name = ref(props.node.heading)
const error = ref('')
watch(
  () => props.node.heading,
  (value) => {
    name.value = value
  },
)

const subtitle = computed(() =>
  [
    props.node.summary,
    t('backoffice.pipelines.ndv.header.id', { id: props.node.id }),
  ]
    .filter(Boolean)
    .join(' · '),
)

function rename() {
  const typed = name.value.trim()
  const wanted =
    typed === props.node.id || typed === props.node.typeTitle ? '' : typed
  if (wanted === (props.node.title === props.node.id ? '' : props.node.title))
    return
  try {
    emit('update:flow', updateStep(props.flow, props.node.id, { name: wanted }))
    error.value = ''
  } catch (failure) {
    if (failure instanceof FlowEditError) {
      error.value = failure.message
      return
    }
    throw failure
  }
}
</script>

<template>
  <header
    class="border-line flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2"
    data-testid="ndv-header"
  >
    <NodeIcon :area="node.area" />
    <div class="flex min-w-0 flex-1 flex-col">
      <TextInput
        id="ndv-name"
        v-model="name"
        :label="t('backoffice.pipelines.ndv.header.name')"
        hide-label
        :maxlength="MAX_STEP_NAME"
        :readonly="readonly"
        :invalid="error !== ''"
        aria-describedby="ndv-name-note"
        class="ndv-name text-title-sm font-bold"
        @change="rename"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
      />
      <p id="ndv-name-note" class="text-ink-muted text-caption truncate px-1">
        {{ subtitle }}
      </p>
      <p v-if="error" class="text-danger text-caption px-1" role="alert">
        {{ error }}
      </p>
    </div>
    <StepStatusTag v-if="status" :status="status" />
    <div class="flex items-center gap-2">
      <Button
        v-if="canTest"
        variant="primary"
        size="sm"
        :disabled="testing || testBlocked !== ''"
        :title="testBlocked || undefined"
        data-testid="test-step"
        @click="emit('test')"
      >
        {{
          testing
            ? t('backoffice.pipelines.ndv.header.starting')
            : t('backoffice.pipelines.ndv.header.test')
        }}
      </Button>
      <div class="flex">
        <IconButton
          :label="t('backoffice.pipelines.ndv.header.previous')"
          class="disabled:pointer-events-none disabled:opacity-50"
          :disabled="!hasPrevious"
          data-testid="ndv-previous"
          @click="emit('previous')"
        >
          <ChevronLeft class="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          :label="t('backoffice.pipelines.ndv.header.next')"
          class="disabled:pointer-events-none disabled:opacity-50"
          :disabled="!hasNext"
          data-testid="ndv-next"
          @click="emit('next')"
        >
          <ChevronRight class="size-4" aria-hidden="true" />
        </IconButton>
      </div>
      <Button size="sm" data-testid="ndv-close" @click="emit('close')">
        {{ t('backoffice.pipelines.ndv.header.close')
        }}<span class="sr-only">
          {{ t('backoffice.pipelines.ndv.header.closeHint') }}</span
        >
      </Button>
    </div>
  </header>
</template>
