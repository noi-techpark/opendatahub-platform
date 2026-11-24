<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { FlowDoc } from '../../../flowdoc/index.ts'
import { stepRecord } from '../forms/references.ts'

const props = defineProps<{ flow: FlowDoc; stepId: string }>()

const { t } = useMessages()

interface Port {
  name: string
  type: string
  description: string
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const step = computed(() => stepRecord(props.flow, props.stepId))
const inputs = computed<Port[]>(() => {
  const given = step.value?.with
  return isObject(given)
    ? Object.entries(given).map(([name, value]) => ({
        name,
        type:
          typeof value === 'string' && value.startsWith('${')
            ? 'reference'
            : typeof value,
        description: typeof value === 'string' ? value : JSON.stringify(value),
      }))
    : []
})
const outputs = computed<Port[]>(() => {
  const declared = step.value?.outputs
  return isObject(declared)
    ? Object.entries(declared).map(([name, spec]) => ({
        name,
        type: isObject(spec) ? String(spec.type ?? '') : '',
        description:
          isObject(spec) && typeof spec.description === 'string'
            ? spec.description
            : '',
      }))
    : []
})
</script>

<template>
  <div
    class="border-line bg-surface-muted rounded-control grid gap-4 border p-3 sm:grid-cols-2"
    data-testid="script-shape"
  >
    <section aria-labelledby="shape-inputs">
      <h4
        id="shape-inputs"
        class="text-ink-muted text-caption font-bold uppercase"
      >
        {{ t('backoffice.pipelines.ndv.shape.inputs') }}
      </h4>
      <p v-if="!inputs.length" class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.ndv.shape.noInputs') }}
      </p>
      <ul class="text-body-sm m-0 list-none p-0">
        <li v-for="port in inputs" :key="port.name" class="truncate">
          <span class="font-mono font-semibold">{{ port.name }}</span>
          <span class="text-ink-muted"> = </span>
          <span class="text-caption font-mono" :title="port.description">{{
            port.description
          }}</span>
        </li>
      </ul>
    </section>
    <section aria-labelledby="shape-outputs">
      <h4
        id="shape-outputs"
        class="text-ink-muted text-caption font-bold uppercase"
      >
        {{ t('backoffice.pipelines.ndv.shape.outputs') }}
      </h4>
      <p v-if="!outputs.length" class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.ndv.shape.noOutputs') }}
      </p>
      <ul class="text-body-sm m-0 list-none p-0">
        <li v-for="port in outputs" :key="port.name">
          <span class="font-mono font-semibold">{{ port.name }}</span>
          <span class="text-ink-muted"> {{ port.type }}</span>
          <span
            v-if="port.description"
            class="text-ink-muted text-caption block"
            >{{ port.description }}</span
          >
        </li>
      </ul>
    </section>
  </div>
</template>
