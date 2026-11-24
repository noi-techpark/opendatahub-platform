<script setup lang="ts">
import { Button, IconButton, Select, TextInput } from '@odh/design-system'
import { X } from '@lucide/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import TextArea from '../../form/TextArea.vue'
import SocketGlyph from '../canvas/SocketGlyph.vue'
import { carriesRef, draggedRef } from '../ndv/ref-drag.ts'
import FieldShell from './FieldShell.vue'
import { referenceOf, type InputRow } from './inputs.ts'
import {
  LIST_EXAMPLE,
  literalText,
  OBJECT_EXAMPLE,
  parseLiteral,
} from './literals.ts'
import MapPicker from './MapPicker.vue'
import { issueText } from './messages.ts'
import type { MappedProblem } from './problems.ts'
import { chipText, defaultWords } from './reference-words.ts'
import { acceptedBy, type RefCandidate } from './references.ts'

const props = withDefaults(
  defineProps<{
    row: InputRow
    // What the step has in `with` for this input; undefined when nothing is set.
    value?: unknown
    candidates: RefCandidate[]
    error?: string
    problems?: MappedProblem[]
  }>(),
  { value: undefined, error: '', problems: () => [] },
)

// `undefined` clears the input.
const emit = defineEmits<{
  pick: [path: string]
  commit: [value: unknown]
  clear: []
}>()

const { t } = useMessages()

const reference = computed(() => referenceOf(props.value))
const fitting = computed(() => acceptedBy(props.candidates, props.row.expected))
const mappedType = computed(
  () =>
    props.candidates.find((candidate) => candidate.path === reference.value)
      ?.type ?? props.row.expected,
)
const customising = ref(false)
const prewired = computed(
  () =>
    props.row.default !== '' &&
    props.value === undefined &&
    !customising.value &&
    reference.value === '',
)
const text = ref(literalText(props.value, props.row.type))
const local = ref('')
const hovering = ref(false)

watch(
  () => [props.value, props.row.type] as const,
  () => {
    text.value = literalText(props.value, props.row.type)
    local.value = ''
    if (props.value !== undefined) {
      customising.value = false
    }
  },
)

const isFile = computed(() => props.row.type === 'file')
const multiline = computed(
  () => props.row.type === 'list' || props.row.type === 'object',
)
const placeholder = computed(() => {
  if (props.row.example) return props.row.example
  if (props.row.type === 'list') return LIST_EXAMPLE
  if (props.row.type === 'object') return OBJECT_EXAMPLE
  return ''
})
const booleans = computed(() => [
  { value: '', label: t('backoffice.pipelines.forms.literal.notSet') },
  { value: 'true', label: t('backoffice.pipelines.forms.input.yes') },
  { value: 'false', label: t('backoffice.pipelines.forms.input.no') },
])

function commit() {
  const parsed = parseLiteral(text.value, props.row.type)
  if (!parsed.ok) {
    local.value = issueText(t, parsed.issue)
    return
  }
  local.value = ''
  emit('commit', parsed.value)
}

function dragOver(event: DragEvent) {
  if (!carriesRef(event)) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  hovering.value = true
}

function drop(event: DragEvent) {
  hovering.value = false
  const path = draggedRef(event)
  if (!path) return
  event.preventDefault()
  emit('pick', path)
}

function choose(value: string | undefined) {
  text.value = value ?? ''
  commit()
}

function clear() {
  customising.value = false
  emit('clear')
}
</script>

<template>
  <div
    class="input-field rounded-control flex flex-col gap-1 border p-3"
    :class="hovering ? 'border-accent bg-surface-muted' : 'border-line'"
    :data-input="row.name"
    @dragover="dragOver"
    @dragleave="hovering = false"
    @drop="drop"
  >
    <FieldShell
      :label="row.label"
      :hint="row.help"
      :error="local || error"
      :problems="problems"
      :required="row.required === true"
    >
      <template #default="{ id, describedby, invalid }">
        <div class="flex items-start gap-2">
          <div class="min-w-0 grow">
            <output
              v-if="reference"
              :id="id"
              class="border-accent bg-surface-muted rounded-control flex min-h-9 items-center gap-2 border px-2 py-1"
              :aria-describedby="describedby"
              :title="reference"
              data-testid="mapped-chip"
            >
              <SocketGlyph
                :type="mappedType === 'any' ? undefined : mappedType"
                :size="14"
              />
              <span
                class="text-body-sm min-w-0 flex-1 truncate font-semibold"
                >{{ chipText(reference, t) }}</span
              >
              <IconButton
                :label="
                  t('backoffice.pipelines.forms.input.stopUsing', {
                    value: chipText(reference, t),
                    label: row.label,
                  })
                "
                data-testid="clear-mapping"
                @click="clear"
              >
                <X class="size-4" aria-hidden="true" />
              </IconButton>
            </output>
            <output
              v-else-if="prewired"
              :id="id"
              class="border-line-strong bg-surface-muted rounded-control flex min-h-9 items-center gap-2 border border-dashed px-2 py-1"
              :aria-describedby="describedby"
              data-testid="prewired-chip"
            >
              <span class="text-body-sm min-w-0 flex-1 truncate italic">{{
                defaultWords(row.default, t)
              }}</span>
              <span class="text-ink-muted text-caption">{{
                t('backoffice.pipelines.forms.input.automatic')
              }}</span>
              <Button
                variant="ghost"
                size="xs"
                :aria-label="
                  t('backoffice.pipelines.forms.input.change', {
                    label: row.label,
                  })
                "
                @click="customising = true"
              >
                {{ t('backoffice.pipelines.forms.input.changeButton') }}
              </Button>
            </output>
            <output
              v-else-if="isFile"
              :id="id"
              class="border-line-strong text-ink-muted text-body-sm rounded-control flex min-h-9 items-center border border-dashed px-2 py-1"
              :aria-describedby="describedby"
            >
              {{ t('backoffice.pipelines.forms.input.fileHint') }}
            </output>
            <Select
              v-else-if="row.type === 'boolean'"
              :id="id"
              :model-value="text"
              :label="row.label"
              :options="booleans"
              block
              :aria-describedby="describedby"
              :aria-invalid="invalid ? true : undefined"
              @update:model-value="choose"
            />
            <TextArea
              v-else-if="multiline"
              :id="id"
              v-model="text"
              :rows="3"
              spellcheck="false"
              :placeholder="placeholder"
              class="text-body-sm font-mono"
              :invalid="invalid"
              :aria-describedby="describedby"
              @change="commit"
            />
            <TextInput
              v-else
              :id="id"
              v-model="text"
              :inputmode="
                row.type === 'integer'
                  ? 'numeric'
                  : row.type === 'number'
                    ? 'decimal'
                    : undefined
              "
              :placeholder="placeholder"
              :invalid="invalid"
              :aria-describedby="describedby"
              @change="commit"
            />
          </div>
          <MapPicker
            :label="row.label"
            :candidates="fitting"
            @pick="emit('pick', $event)"
          />
        </div>
      </template>
    </FieldShell>
  </div>
</template>
