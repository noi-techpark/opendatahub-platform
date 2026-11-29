<script setup lang="ts">
import { Button, Select, TextInput } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import {
  IDENT_PATTERN,
  removeParam,
  renameParam,
  setParam,
  type FlowDoc,
  type ParamSpec,
  type ValueType,
} from '../../../flowdoc/index.ts'
import EditText from './EditText.vue'
import FieldShell from './FieldShell.vue'
import LiteralEditor from './LiteralEditor.vue'
import { literalText, parseLiteral } from './literals.ts'
import { issueText } from './messages.ts'
import { problemsAt, type MappedProblem } from './problems.ts'
import { useEdits } from './use-edits.ts'

const props = withDefaults(
  defineProps<{ flow: FlowDoc; problems?: MappedProblem[] }>(),
  { problems: () => [] },
)

const emit = defineEmits<{ 'update:flow': [flow: FlowDoc] }>()

const TYPES: ValueType[] = [
  'string',
  'integer',
  'number',
  'boolean',
  'list',
  'object',
]

const { t } = useMessages()
const edits = useEdits((next) => emit('update:flow', next))
const newName = ref('')
const newType = ref<ValueType>('string')
const typeOptions = TYPES.map((type) => ({ value: type, label: type }))

const params = computed(() => {
  const value = props.flow.definition?.params
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return []
  }
  return Object.entries(value).map(([name, spec]) => ({
    name,
    spec: spec as ParamSpec,
  }))
})

function problemsFor(name: string, field = '') {
  return problemsAt(props.problems, null, `params.${name}${field}`)
}

function save(name: string, spec: ParamSpec) {
  edits.apply(name, () => setParam(props.flow, name, spec))
}

function change(name: string, spec: ParamSpec, part: Partial<ParamSpec>) {
  save(name, { ...spec, ...part })
}

// Another type invalidates the default and the choices, so they go with it.
function retype(name: string, spec: ParamSpec, type: ValueType) {
  save(name, { type, description: spec.description })
}

function enumText(spec: ParamSpec): string {
  return (spec.enum ?? [])
    .map((item) => literalText(item, spec.type))
    .join('\n')
}

function changeEnum(name: string, spec: ParamSpec, text: string) {
  const items: unknown[] = []
  for (const line of text.split('\n')) {
    if (line.trim() === '') {
      continue
    }
    const parsed = parseLiteral(line, spec.type)
    if (!parsed.ok) {
      edits.fail(
        `${name}.enum`,
        t('backoffice.pipelines.forms.params.badChoice', {
          choice: line,
          reason: issueText(t, parsed.issue),
        }),
      )
      return
    }
    items.push(parsed.value)
  }
  edits.clear(`${name}.enum`)
  change(name, spec, { enum: items.length > 0 ? items : undefined })
}

function rename(name: string, value: string) {
  const next = value.trim()
  if (next === name) {
    return
  }
  edits.apply(name, () => renameParam(props.flow, name, next))
}

function remove(name: string) {
  edits.apply(name, () => removeParam(props.flow, name))
}

function add() {
  const name = newName.value.trim()
  if (!IDENT_PATTERN.test(name)) {
    edits.fail('new', t('backoffice.pipelines.forms.params.badName'))
    return
  }
  const done = edits.apply('new', () =>
    setParam(props.flow, name, { type: newType.value }),
  )
  if (done) {
    newName.value = ''
  }
}
</script>

<template>
  <section class="flex flex-col gap-3" aria-labelledby="params-heading">
    <div>
      <h3 id="params-heading" class="text-body-lg font-bold">
        {{ t('backoffice.pipelines.forms.params.title') }}
      </h3>
      <p class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.forms.params.hint') }}
      </p>
    </div>
    <p v-if="params.length === 0" class="text-ink-muted text-body-sm">
      {{ t('backoffice.pipelines.forms.params.none') }}
    </p>
    <fieldset
      v-for="param in params"
      :key="param.name"
      class="border-line rounded-control flex flex-col gap-3 border p-3"
      :data-param="param.name"
    >
      <legend class="sr-only">
        {{
          t('backoffice.pipelines.forms.params.legend', { name: param.name })
        }}
      </legend>
      <div class="grid gap-3 md:grid-cols-[2fr_1fr]">
        <EditText
          :label="
            t('backoffice.pipelines.forms.params.nameOf', { name: param.name })
          "
          :model-value="param.name"
          mono
          :error="edits.errors[param.name]"
          :problems="
            problemsFor(param.name).filter(
              (problem) => problem.field === `params.${param.name}`,
            )
          "
          @commit="rename(param.name, $event)"
        />
        <FieldShell
          :label="
            t('backoffice.pipelines.forms.params.typeOf', { name: param.name })
          "
          :problems="problemsFor(param.name, '.type')"
        >
          <template #default="{ id, describedby, invalid }">
            <Select
              :id="id"
              :model-value="param.spec.type"
              :label="
                t('backoffice.pipelines.forms.params.typeOf', {
                  name: param.name,
                })
              "
              :options="typeOptions"
              block
              :aria-describedby="describedby"
              :aria-invalid="invalid ? true : undefined"
              @update:model-value="
                retype(param.name, param.spec, $event as ValueType)
              "
            />
          </template>
        </FieldShell>
      </div>
      <LiteralEditor
        :label="
          t('backoffice.pipelines.forms.params.defaultOf', { name: param.name })
        "
        :type="param.spec.type"
        :model-value="param.spec.default"
        :problems="problemsFor(param.name, '.default')"
        @commit="change(param.name, param.spec, { default: $event })"
      />
      <EditText
        :label="
          t('backoffice.pipelines.forms.params.enumOf', { name: param.name })
        "
        :hint="t('backoffice.pipelines.forms.params.enumHint')"
        multiline
        mono
        :model-value="enumText(param.spec)"
        :error="edits.errors[`${param.name}.enum`]"
        :problems="problemsFor(param.name, '.enum')"
        @commit="changeEnum(param.name, param.spec, $event)"
      />
      <EditText
        :label="
          t('backoffice.pipelines.forms.params.descriptionOf', {
            name: param.name,
          })
        "
        :hint="t('backoffice.pipelines.forms.params.descriptionHint')"
        :model-value="param.spec.description ?? ''"
        :problems="problemsFor(param.name, '.description')"
        @commit="
          change(param.name, param.spec, {
            description: $event.trim() || undefined,
          })
        "
      />
      <div>
        <Button
          variant="danger"
          size="sm"
          :aria-label="
            t('backoffice.pipelines.forms.params.remove', { name: param.name })
          "
          @click="remove(param.name)"
        >
          {{ t('backoffice.pipelines.forms.remove') }}
        </Button>
      </div>
    </fieldset>
    <div class="flex flex-wrap items-end gap-2">
      <FieldShell
        :label="t('backoffice.pipelines.forms.params.newName')"
        :error="edits.errors.new"
      >
        <template #default="{ id, describedby, invalid }">
          <TextInput
            :id="id"
            v-model="newName"
            spellcheck="false"
            class="text-body-sm font-mono"
            :invalid="invalid"
            :aria-describedby="describedby"
            @keydown.enter.prevent="add"
          />
        </template>
      </FieldShell>
      <FieldShell :label="t('backoffice.pipelines.forms.params.newType')">
        <template #default="{ id }">
          <Select
            :id="id"
            :model-value="newType"
            :label="t('backoffice.pipelines.forms.params.newType')"
            :options="typeOptions"
            @update:model-value="newType = $event as ValueType"
          />
        </template>
      </FieldShell>
      <Button @click="add">
        {{ t('backoffice.pipelines.forms.params.add') }}
      </Button>
    </div>
  </section>
</template>
