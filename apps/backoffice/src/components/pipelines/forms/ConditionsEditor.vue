<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import {
  addCondition,
  removeCondition,
  updateCondition,
  type Condition,
  type ConditionList,
  type FlowDoc,
} from '../../../flowdoc/index.ts'
import ConditionRow from './ConditionRow.vue'
import { problemsAt, type MappedProblem } from './problems.ts'
import { stepRecord, type RefCandidate } from './references.ts'
import { useEdits } from './use-edits.ts'

const props = withDefaults(
  defineProps<{
    flow: FlowDoc
    stepId: string
    list: ConditionList
    candidates: RefCandidate[]
    problems?: MappedProblem[]
  }>(),
  { problems: () => [] },
)

const emit = defineEmits<{ 'update:flow': [flow: FlowDoc] }>()

const { t } = useMessages()
const edits = useEdits((next) => emit('update:flow', next))
let nextUid = 0

// A row keeps its identity from the moment the author starts it until it is removed, so the
// focus stays in it when it turns from an unfinished row into a stored condition.
const stored = ref<number[]>([])
const unfinished = ref<number[]>([])

const heading = computed(() =>
  props.list === 'when'
    ? t('backoffice.pipelines.forms.conditions.whenTitle')
    : t('backoffice.pipelines.forms.conditions.stopTitle'),
)
const explanation = computed(() =>
  props.list === 'when'
    ? t('backoffice.pipelines.forms.conditions.whenHint')
    : t('backoffice.pipelines.forms.conditions.stopHint'),
)

const conditions = computed<Condition[]>(() => {
  const value = stepRecord(props.flow, props.stepId)?.[props.list]
  return Array.isArray(value) ? (value as Condition[]) : []
})

watch(
  () => conditions.value.length,
  (length) => {
    while (stored.value.length < length) {
      stored.value.push(nextUid++)
    }
    stored.value.length = length
  },
  { immediate: true, flush: 'sync' },
)

interface Row {
  uid: number
  position: number
  condition: Condition | null
}

const rows = computed<Row[]>(() => [
  ...stored.value.map((uid, position) => ({
    uid,
    position,
    condition: conditions.value[position] ?? null,
  })),
  ...unfinished.value.map((uid) => ({ uid, position: -1, condition: null })),
])

function label(index: number): string {
  return t(
    props.list === 'when'
      ? 'backoffice.pipelines.forms.conditions.rowWhen'
      : 'backoffice.pipelines.forms.conditions.rowStop',
    { number: index + 1 },
  )
}

function key(row: Row): string {
  return row.position >= 0 ? `${props.list}[${row.position}]` : `new-${row.uid}`
}

function change(row: Row, condition: Condition) {
  if (row.condition) {
    edits.apply(key(row), () =>
      updateCondition(
        props.flow,
        props.stepId,
        props.list,
        row.position,
        condition,
      ),
    )
    return
  }
  const done = edits.apply(key(row), () =>
    addCondition(props.flow, props.stepId, props.list, condition),
  )
  if (done && row.position < 0) {
    unfinished.value = unfinished.value.filter((uid) => uid !== row.uid)
    stored.value.push(row.uid)
  }
}

function remove(row: Row) {
  if (row.position < 0) {
    unfinished.value = unfinished.value.filter((uid) => uid !== row.uid)
    edits.clear(key(row))
    return
  }
  const done = edits.apply(key(row), () =>
    removeCondition(props.flow, props.stepId, props.list, row.position),
  )
  if (done) {
    stored.value.splice(row.position, 1)
  }
}

function add() {
  unfinished.value = [...unfinished.value, nextUid++]
}

const listProblems = computed(() =>
  problemsAt(props.problems, props.stepId, props.list).filter(
    (problem) => problem.field === props.list,
  ),
)
</script>

<template>
  <section
    class="flex flex-col gap-3"
    :aria-label="heading"
    :data-conditions="list"
  >
    <div>
      <h3 class="text-body-lg font-bold">{{ heading }}</h3>
      <p class="text-ink-muted text-body-sm">{{ explanation }}</p>
    </div>
    <ConditionRow
      v-for="(row, index) in rows"
      :key="row.uid"
      :condition="row.condition"
      :candidates="candidates"
      :label="label(index)"
      :error="edits.errors[key(row)]"
      :problems="
        row.position >= 0 ? problemsAt(problems, stepId, key(row)) : []
      "
      @change="change(row, $event)"
      @remove="remove(row)"
    />
    <ul v-if="listProblems.length > 0" class="text-danger text-body-sm">
      <li v-for="problem in listProblems" :key="problem.message">
        <span class="sr-only"
          >{{ t('backoffice.pipelines.forms.error') }}: </span
        >{{ problem.message }}
      </li>
    </ul>
    <div>
      <Button size="sm" @click="add">
        {{ t('backoffice.pipelines.forms.conditions.add') }}
      </Button>
    </div>
  </section>
</template>
