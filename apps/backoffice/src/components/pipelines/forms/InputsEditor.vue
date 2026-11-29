<script setup lang="ts">
import { Button, TextInput } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import {
  IDENT_PATTERN,
  removeInput,
  setInput,
  type FlowDoc,
} from '../../../flowdoc/index.ts'
import type { StepType } from '../../../composables/engine-types.ts'
import FieldShell from './FieldShell.vue'
import InputField from './InputField.vue'
import { inputRows, inputValue, type InputRow } from './inputs.ts'
import { problemsAt, type MappedProblem } from './problems.ts'
import { typeAccepts, type RefCandidate } from './references.ts'
import { useEdits } from './use-edits.ts'

const props = withDefaults(
  defineProps<{
    flow: FlowDoc
    stepId: string
    stepTypes: StepType[]
    candidates: RefCandidate[]
    // Scripts take inputs of any name; a builtin step takes the ones its type declares.
    allowAdd?: boolean
    problems?: MappedProblem[]
  }>(),
  { allowAdd: false, problems: () => [] },
)

const emit = defineEmits<{ 'update:flow': [flow: FlowDoc] }>()

const { t } = useMessages()
const edits = useEdits((next) => emit('update:flow', next))
const added = ref<string[]>([])
const newName = ref('')

const rows = computed(() =>
  inputRows(props.flow, props.stepId, props.stepTypes, added.value),
)
const main = computed(() => rows.value.filter((row) => !row.optional))
const optional = computed(() => rows.value.filter((row) => row.optional))
const optionalSet = computed(() => optional.value.filter(isSet))
// Open while the author works in it: clearing the last value must not close it under them.
const optionalOpen = ref(optionalSet.value.length > 0)
watch(optionalSet, (now) => {
  if (now.length > 0) optionalOpen.value = true
})

function valueOf(row: InputRow): unknown {
  return inputValue(props.flow, props.stepId, row.name)
}

function isSet(row: InputRow): boolean {
  return valueOf(row) !== undefined
}

function key(row: InputRow): string {
  return `with.${row.name}`
}

// A drag or a pick may bring a value the input cannot hold: it is refused with the reason.
function pick(row: InputRow, path: string) {
  const candidate = props.candidates.find((item) => item.path === path)
  if (candidate && !typeAccepts(row.expected, candidate.type)) {
    edits.fail(
      key(row),
      t('backoffice.pipelines.forms.inputs.wrongType', {
        actual: candidate.type,
        label: row.label,
        expected: row.expected,
      }),
    )
    return
  }
  edits.apply(key(row), () =>
    setInput(props.flow, props.stepId, row.name, { ref: path }),
  )
}

function commit(row: InputRow, value: unknown) {
  if (value === undefined) {
    clear(row)
    return
  }
  edits.apply(key(row), () =>
    setInput(props.flow, props.stepId, row.name, { literal: value }),
  )
}

function clear(row: InputRow) {
  added.value = added.value.filter((name) => name !== row.name)
  edits.apply(key(row), () => removeInput(props.flow, props.stepId, row.name))
}

function add() {
  const name = newName.value.trim()
  if (!IDENT_PATTERN.test(name)) {
    edits.fail('add', t('backoffice.pipelines.forms.inputs.badName'))
    return
  }
  if (rows.value.some((row) => row.name === name)) {
    edits.fail(
      'add',
      t('backoffice.pipelines.forms.inputs.duplicate', { name }),
    )
    return
  }
  edits.clear('add')
  added.value = [...added.value, name]
  newName.value = ''
}
</script>

<template>
  <fieldset class="flex flex-col gap-3" data-section="inputs">
    <legend class="text-body-lg mb-1 font-bold">
      {{ t('backoffice.pipelines.forms.inputs.title') }}
    </legend>
    <p v-if="rows.length === 0" class="text-ink-muted text-body-sm">
      {{ t('backoffice.pipelines.forms.inputs.none') }}
    </p>
    <InputField
      v-for="row in main"
      :key="row.name"
      :row="row"
      :value="valueOf(row)"
      :candidates="candidates"
      :error="edits.errors[key(row)]"
      :problems="problemsAt(problems, stepId, key(row))"
      @pick="pick(row, $event)"
      @commit="commit(row, $event)"
      @clear="clear(row)"
    />
    <details
      v-if="optional.length > 0"
      class="optional-inputs border-line rounded-control flex flex-col gap-3 border p-3"
      data-section="optional-inputs"
      :open="optionalOpen"
      @toggle="optionalOpen = ($event.target as HTMLDetailsElement).open"
    >
      <summary class="cursor-pointer font-bold">
        {{
          t('backoffice.pipelines.forms.inputs.optional', {
            count: optional.length,
          })
        }}
      </summary>
      <div class="mt-3 flex flex-col gap-3">
        <InputField
          v-for="row in optional"
          :key="row.name"
          :row="row"
          :value="valueOf(row)"
          :candidates="candidates"
          :error="edits.errors[key(row)]"
          :problems="problemsAt(problems, stepId, key(row))"
          @pick="pick(row, $event)"
          @commit="commit(row, $event)"
          @clear="clear(row)"
        />
      </div>
    </details>
    <div v-if="allowAdd" class="flex items-end gap-2">
      <FieldShell
        class="grow"
        :label="t('backoffice.pipelines.forms.inputs.addLabel')"
        :hint="t('backoffice.pipelines.forms.inputs.addHint')"
        :error="edits.errors.add"
      >
        <template #default="{ id, describedby, invalid }">
          <TextInput
            :id="id"
            v-model="newName"
            :invalid="invalid"
            :aria-describedby="describedby"
            @keydown.enter.prevent="add"
          />
        </template>
      </FieldShell>
      <Button @click="add">
        {{ t('backoffice.pipelines.forms.inputs.addButton') }}
      </Button>
    </div>
  </fieldset>
</template>
