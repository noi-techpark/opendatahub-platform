<script setup lang="ts">
import { Checkbox } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, useId } from 'vue'
import {
  BOUNDS,
  DEFAULT_FOREACH_ITEMS,
  DEFAULT_FOREACH_PARALLEL,
  setForEach,
  type FlowDoc,
  type ForEach,
} from '../../../flowdoc/index.ts'
import EditText from './EditText.vue'
import FieldShell from './FieldShell.vue'
import NumberField from './NumberField.vue'
import ReferencePicker from './ReferencePicker.vue'
import { problemsAt, type MappedProblem } from './problems.ts'
import { acceptedBy, stepRecord, type RefCandidate } from './references.ts'
import { useEdits } from './use-edits.ts'

const props = withDefaults(
  defineProps<{
    flow: FlowDoc
    stepId: string
    candidates: RefCandidate[]
    problems?: MappedProblem[]
  }>(),
  { problems: () => [] },
)

const emit = defineEmits<{ 'update:flow': [flow: FlowDoc] }>()

const { t } = useMessages()
const id = useId()
const edits = useEdits((next) => emit('update:flow', next))

const forEach = computed<Partial<ForEach> | null>(() => {
  const value = stepRecord(props.flow, props.stepId)?.forEach
  return typeof value === 'object' && value !== null
    ? (value as Partial<ForEach>)
    : null
})
const listPath = computed(() => {
  const match = /^\$\{\s*([^}\s]+)\s*\}$/.exec(forEach.value?.items ?? '')
  return match?.[1] ?? ''
})
// The item of the step itself is no list to repeat over.
const lists = computed(() =>
  acceptedBy(
    props.candidates.filter((item) => item.group !== 'item'),
    'list',
  ),
)

function problemsFor(field: string) {
  return problemsAt(props.problems, props.stepId, field)
}

function current(): ForEach {
  return {
    items: forEach.value?.items ?? '',
    as: forEach.value?.as ?? 'item',
    ...(forEach.value?.maxParallel !== undefined
      ? { maxParallel: forEach.value.maxParallel }
      : {}),
    ...(forEach.value?.maxItems !== undefined
      ? { maxItems: forEach.value.maxItems }
      : {}),
  }
}

function toggle(on: boolean) {
  if (!on) {
    edits.apply('forEach', () => setForEach(props.flow, props.stepId, null))
    return
  }
  const first = lists.value.find((item) => item.type === 'list')
  if (!first) {
    edits.fail('forEach', t('backoffice.pipelines.forms.forEach.noList'))
    return
  }
  edits.apply('forEach', () =>
    setForEach(props.flow, props.stepId, {
      items: `\${${first.path}}`,
      as: 'item',
    }),
  )
}

function edit(key: string, change: Partial<ForEach>) {
  edits.apply(`forEach.${key}`, () =>
    setForEach(props.flow, props.stepId, { ...current(), ...change }),
  )
}

function optional(key: 'maxParallel' | 'maxItems', value: number | null) {
  const next = current()
  delete next[key]
  edits.apply(`forEach.${key}`, () =>
    setForEach(props.flow, props.stepId, {
      ...next,
      ...(value === null ? {} : { [key]: value }),
    }),
  )
}
</script>

<template>
  <fieldset class="flex flex-col gap-3" data-section="forEach">
    <legend class="text-body-lg mb-1 font-bold">
      {{ t('backoffice.pipelines.forms.forEach.title') }}
    </legend>
    <Checkbox
      :model-value="forEach !== null"
      :label="t('backoffice.pipelines.forms.forEach.label')"
      @update:model-value="toggle"
    />
    <p class="text-ink-muted text-body-sm">
      {{ t('backoffice.pipelines.forms.forEach.hint') }}
    </p>
    <p
      v-if="edits.errors.forEach"
      class="text-danger text-body-sm"
      role="alert"
    >
      <span class="sr-only">{{ t('backoffice.pipelines.forms.error') }}: </span
      >{{ edits.errors.forEach }}
    </p>
    <div v-if="forEach" class="grid gap-3 md:grid-cols-2">
      <FieldShell
        :label="t('backoffice.pipelines.forms.forEach.list')"
        :hint="t('backoffice.pipelines.forms.forEach.listHint')"
        :error="edits.errors['forEach.items']"
        :problems="problemsFor('forEach.items')"
        required
      >
        <template #default="{ id: fieldId, describedby, invalid }">
          <ReferencePicker
            :id="fieldId"
            :model-value="listPath"
            :candidates="lists"
            expected="list"
            :invalid="invalid"
            :describedby="describedby"
            @pick="(path) => path && edit('items', { items: `\${${path}}` })"
          />
        </template>
      </FieldShell>
      <EditText
        :key="`${id}-as`"
        :label="t('backoffice.pipelines.forms.forEach.name')"
        :model-value="forEach.as ?? ''"
        :hint="
          t('backoffice.pipelines.forms.forEach.nameHint', {
            plain: '${name}',
            field: '${name.field}',
          })
        "
        mono
        required
        :error="edits.errors['forEach.as']"
        :problems="problemsFor('forEach.as')"
        @commit="edit('as', { as: $event })"
      />
      <NumberField
        :label="t('backoffice.pipelines.forms.forEach.parallel')"
        :model-value="forEach.maxParallel"
        :bounds="BOUNDS.forEachMaxParallel"
        :placeholder="String(DEFAULT_FOREACH_PARALLEL)"
        :hint="
          t('backoffice.pipelines.forms.forEach.parallelHint', {
            default: DEFAULT_FOREACH_PARALLEL,
            min: BOUNDS.forEachMaxParallel.min,
            max: BOUNDS.forEachMaxParallel.max,
          })
        "
        :error="edits.errors['forEach.maxParallel']"
        :problems="problemsFor('forEach.maxParallel')"
        @commit="optional('maxParallel', $event)"
      />
      <NumberField
        :label="t('backoffice.pipelines.forms.forEach.longest')"
        :model-value="forEach.maxItems"
        :bounds="BOUNDS.forEachMaxItems"
        :placeholder="String(DEFAULT_FOREACH_ITEMS)"
        :hint="
          t('backoffice.pipelines.forms.forEach.longestHint', {
            default: DEFAULT_FOREACH_ITEMS,
            min: BOUNDS.forEachMaxItems.min,
            max: BOUNDS.forEachMaxItems.max,
          })
        "
        :error="edits.errors['forEach.maxItems']"
        :problems="problemsFor('forEach.maxItems')"
        @commit="optional('maxItems', $event)"
      />
    </div>
  </fieldset>
</template>
