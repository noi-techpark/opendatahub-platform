<script setup lang="ts">
import { Play } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { FlowDoc } from '../../../flowdoc/index.ts'
import { problemsOf } from '../../../composables/engine-problems.ts'
import type { FlowRun, FlowTarget } from '../../../composables/engine-types.ts'
import { useCreateTestRun } from '../../../composables/use-engine.ts'
import { useScriptDrafts } from '../../../composables/use-script-drafts.ts'
import { Alert, Button, Checkbox } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { errorText } from '../../../api/error-text.ts'
import SelectField from '../../form/SelectField.vue'
import SearchSelectField from '../../form/SearchSelectField.vue'
import TextField from '../../form/TextField.vue'
import { overrideOf, scriptsUsed, testRunRequest } from '../testrun/requests.ts'
import { targetOptions, useTestTargets } from '../testrun/use-test-targets.ts'

const props = defineProps<{
  flow: string
  target: FlowTarget
  doc: FlowDoc
  syntaxError: boolean
  // The run on the canvas, whose recorded steps a new run can reuse.
  run?: FlowRun
}>()
const emit = defineEmits<{ started: [run: FlowRun]; more: [] }>()

const { t } = useMessages()
const open = ref(false)
const root = ref<HTMLElement>()
const distributionId = ref('')
const datasetId = ref('')
const untilStep = ref('')
const reuse = ref(true)
const failure = ref('')
const start = useCreateTestRun()
const drafts = useScriptDrafts()

const targets = useTestTargets(
  () => props.flow,
  () => props.target === 'distribution' && open.value,
)
const reusable = computed(
  () =>
    props.run !== undefined &&
    props.run.flow === props.flow &&
    !props.run.outputsExpired,
)
const missing = computed(() => {
  if (props.syntaxError)
    return t('backoffice.pipelines.flowEditor.test.syntaxError')
  if (props.target === 'distribution' && !distributionId.value.trim())
    return t('backoffice.pipelines.flowEditor.test.chooseDistribution')
  if (props.target === 'dataset' && !datasetId.value.trim())
    return t('backoffice.pipelines.flowEditor.test.enterDataset')
  return ''
})
const untilOptions = computed(() => [
  { value: '', label: t('backoffice.pipelines.flowEditor.test.everyStep') },
  ...props.doc.graph.steps.map((step) => ({ value: step, label: step })),
])

watch(open, (now) => {
  if (!now) return
  failure.value = ''
  if (props.run?.distributionId && !distributionId.value)
    distributionId.value = props.run.distributionId
  if (props.run?.datasetId && !datasetId.value)
    datasetId.value = props.run.datasetId
})
watch(
  () => targets.data.value,
  (list) => {
    if (!distributionId.value && list?.[0]) distributionId.value = list[0].id
  },
)

function outside(event: Event) {
  if (!root.value?.contains(event.target as Node)) close(false)
}

function close(focus = true) {
  open.value = false
  document.removeEventListener('pointerdown', outside, true)
  if (focus)
    root.value
      ?.querySelector<HTMLButtonElement>('[data-testid=test-flow-button]')
      ?.focus()
}

async function toggle() {
  if (open.value) {
    close()
    return
  }
  open.value = true
  document.addEventListener('pointerdown', outside, true)
  await nextTick()
  root.value?.querySelector<HTMLElement>('input, select')?.focus()
}

function onKeydown(event: KeyboardEvent) {
  // Escape in an open select closes its list, not the popover.
  const expanded =
    (event.target as HTMLElement).getAttribute('aria-expanded') === 'true'
  if (event.key === 'Escape' && open.value && !expanded) {
    event.preventDefault()
    event.stopPropagation()
    close()
  }
}

async function submit() {
  failure.value = ''
  if (missing.value) return
  const scripts: Record<string, NonNullable<ReturnType<typeof overrideOf>>> = {}
  for (const script of scriptsUsed(props.doc)) {
    const override = overrideOf(
      { kind: 'draft' },
      drafts.get(script.name)?.content,
    )
    if (override) scripts[script.name] = override
  }
  const source = props.run
  const reusing = reuse.value && reusable.value && source
  try {
    const queued = await start.mutateAsync(
      testRunRequest({
        flow: props.flow,
        source: { draft: props.doc.text },
        target: {
          ...(props.target === 'distribution'
            ? { distributionId: distributionId.value.trim() }
            : {}),
          ...(props.target === 'dataset'
            ? { datasetId: datasetId.value.trim() }
            : {}),
        },
        untilStep: untilStep.value,
        ...(reusing ? { reuseFrom: source.id } : {}),
        dryRun: true,
        scripts,
      }),
    )
    close(false)
    emit('started', queued)
  } catch (error) {
    const problems = problemsOf(error)
    failure.value = problems.length
      ? `${errorText(error, t)}: ${problems.map((item) => item.message).join('; ')}`
      : errorText(error, t)
  }
}

onBeforeUnmount(() =>
  document.removeEventListener('pointerdown', outside, true),
)
</script>

<template>
  <div ref="root" class="relative" @keydown="onKeydown">
    <Button
      variant="primary"
      size="sm"
      class="shadow-[0_6px_16px_rgb(var(--color-ink)/0.12)]"
      aria-haspopup="dialog"
      :aria-expanded="open"
      data-testid="test-flow-button"
      @click="toggle"
    >
      <template #leading>
        <Play class="size-3.5" aria-hidden="true" />
      </template>
      {{ t('backoffice.pipelines.flowEditor.test.button') }}
    </Button>
    <form
      v-if="open"
      class="border-line bg-surface text-ink rounded-control absolute bottom-full left-1/2 mb-2 flex w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-3 border p-4 shadow-[0_6px_16px_rgb(var(--color-ink)/0.12)]"
      :aria-label="t('backoffice.pipelines.flowEditor.test.button')"
      novalidate
      data-testid="test-flow-popover"
      @submit.prevent="submit"
    >
      <p class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.flowEditor.test.intro') }}
      </p>
      <SearchSelectField
        v-if="target === 'distribution'"
        v-model="distributionId"
        :label="t('backoffice.pipelines.flowEditor.test.distribution')"
        :options="targetOptions(targets.data.value ?? [])"
        allow-custom
        mono
        required
        :to="root"
      />
      <TextField
        v-else-if="target === 'dataset'"
        v-model="datasetId"
        :label="t('backoffice.pipelines.flowEditor.test.dataset')"
        mono
        required
      />
      <p v-else class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.flowEditor.test.wholeCatalog') }}
      </p>
      <SelectField
        v-model="untilStep"
        :label="t('backoffice.pipelines.flowEditor.test.until')"
        :options="untilOptions"
        :to="root"
      />
      <Checkbox
        v-if="reusable"
        v-model="reuse"
        :label="t('backoffice.pipelines.flowEditor.test.reuse')"
      />
      <Alert v-if="failure" tone="danger">{{ failure }}</Alert>
      <p v-if="missing" class="text-ink-muted text-body-sm">{{ missing }}</p>
      <div class="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          :disabled="start.isPending.value || Boolean(missing)"
          :loading="start.isPending.value"
          data-testid="start-test-run"
        >
          {{
            start.isPending.value
              ? t('backoffice.pipelines.flowEditor.test.starting')
              : t('backoffice.pipelines.flowEditor.test.start')
          }}
        </Button>
        <Button
          size="sm"
          @click="
            () => {
              close(false)
              emit('more')
            }
          "
        >
          {{ t('backoffice.pipelines.flowEditor.test.more') }}
        </Button>
      </div>
    </form>
  </div>
</template>
