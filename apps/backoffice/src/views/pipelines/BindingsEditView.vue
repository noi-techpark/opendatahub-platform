<script setup lang="ts">
import {
  Alert,
  Button,
  Checkbox,
  ChoiceChipGroup,
  Tag,
} from '@odh/design-system'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, reactive, ref, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { natureValues, standardNameValues } from '../../api/catalog.ts'
import { useRoles } from '../../composables/use-roles.ts'
import { useAdminDatasets } from '../../composables/use-admin.ts'
import type {
  Binding,
  BindingInput,
  BindingScope,
} from '../../composables/engine-types.ts'
import {
  useBinding,
  useBindingHistory,
  useBindings,
  useDeleteBinding,
  useFlowRevision,
  useFlows,
  useSaveBinding,
} from '../../composables/use-engine.ts'
import { useTestTargets } from '../../components/pipelines/testrun/use-test-targets.ts'
import { natureKeys, standardKeys } from '../../catalog/labels.ts'
import ListPage from '../../components/ListPage.vue'
import SelectField from '../../components/form/SelectField.vue'
import TextField from '../../components/form/TextField.vue'
import ConfirmDialog from '../../components/pipelines/bindings/ConfirmDialog.vue'
import ParamsForm from '../../components/pipelines/bindings/ParamsForm.vue'
import ScriptPins from '../../components/pipelines/bindings/ScriptPins.vue'
import RevisionPin from '../../components/pipelines/bindings/RevisionPin.vue'
import { scriptsUsed } from '../../components/pipelines/testrun/requests.ts'
import { loadFlow } from '../../flowdoc/index.ts'
import {
  bindingTags,
  matchText,
} from '../../components/pipelines/bindings/binding-text.ts'
import { useTimes } from '../../components/pipelines/bindings/times.ts'
import {
  pinChoices,
  pinsToSave,
  scheduleFromParts,
  scheduleParts,
  scheduleProblem,
  type ScheduleParts,
} from '../../components/pipelines/bindings/bindings.ts'
import {
  paramFields,
  paramsToSave,
  paramStates,
  undeclared,
  type ParamStates,
} from '../../components/pipelines/bindings/params.ts'
import ScheduleField from '../../components/pipelines/bindings/ScheduleField.vue'
import QueryState from '../../components/QueryState.vue'

const { can } = useRoles()
const { t } = useMessages()
const { when } = useTimes()

function key(name: string) {
  return `backoffice.pipelines.bindings.edit.${name}` as MessageKey
}

function formKey(name: string) {
  return `backoffice.pipelines.bindings.form.${name}` as MessageKey
}

function words(name: string) {
  return `backoffice.pipelines.words.${name}` as MessageKey
}

const route = useRoute()
const router = useRouter()
const creating = computed(() => route.path.endsWith('/bindings/new'))
const id = computed(() =>
  creating.value ? '' : String(route.params.bindingId),
)
const canAuthor = computed(() => can('pipeline-author'))

const existing = useBinding(id)
const history = useBindingHistory(id)
const flows = useFlows()
const save = useSaveBinding()
const remove = useDeleteBinding()
const deleteDialog = ref<InstanceType<typeof ConfirmDialog>>()

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

const form = reactive({
  scope: 'rule' as BindingScope,
  flow: '',
  standard: '',
  nature: '',
  datasetId: '',
  distributionId: '',
  enabled: true,
  schedule: scheduleParts(undefined) as ScheduleParts,
  pin: '',
})
const pageId = useId()
const scriptPins = ref<Record<string, string>>({})
const startFrom = ref('')
const states = ref<ParamStates>({})
const errors = ref<Record<string, string>>({})
const message = ref('')
const failure = ref('')

const pinNumber = computed(() => (form.pin ? Number(form.pin) : undefined))
const revision = useFlowRevision(
  () => form.flow,
  pinNumber,
  () => Boolean(form.flow),
)
const scriptsOfRevision = computed(() => {
  const content = revision.data.value?.content
  return content ? scriptsUsed(loadFlow(content)) : []
})
const fields = computed(() =>
  paramFields(revision.data.value?.definition?.params),
)
const ownParams = computed(() => existing.data.value?.params ?? {})
const stale = computed(() => undeclared(fields.value, ownParams.value))
// Saving needs the declared params to know what to keep; until they load, or when they cannot, it waits.
const paramsUnknown = computed(
  () =>
    Boolean(form.flow) &&
    (revision.isPending.value || Boolean(revision.error.value)),
)

function fill() {
  const fresh = paramStates(fields.value, ownParams.value)
  states.value = { ...fresh, ...states.value }
}
watch(fields, fill)

function load(binding: Binding) {
  form.scope = binding.scope
  form.flow = binding.flow
  form.standard = binding.match?.standard ?? ''
  form.nature = binding.match?.nature ?? ''
  form.datasetId = binding.datasetId ?? ''
  form.distributionId = binding.distributionId ?? ''
  form.enabled = binding.enabled
  form.schedule = scheduleParts(binding.schedule)
  form.pin = binding.pinnedRevision ? String(binding.pinnedRevision) : ''
  scriptPins.value = pinChoices(binding.scriptPins)
  states.value = {}
  fill()
}

watch(
  () => existing.data.value,
  (binding) => binding && load(binding),
  { immediate: true },
)

if (creating.value) {
  const scope = text(route.query.scope)
  if (
    scope === 'rule' ||
    scope === 'dataset' ||
    scope === 'distribution' ||
    scope === 'all'
  )
    form.scope = scope
  form.flow = text(route.query.flow)
  form.datasetId = text(route.query.datasetId)
  form.distributionId = text(route.query.distributionId)
  form.standard = text(route.query.standard)
  form.nature = text(route.query.nature)
}

const flowOptions = computed(() => [
  { value: '', label: t(key('chooseFlow')) },
  ...(flows.data.value ?? []).map((item) => ({
    value: item.name,
    label: item.name,
  })),
])
const flowTarget = computed(
  () => flows.data.value?.find((item) => item.name === form.flow)?.target,
)
const targetWords = computed(() =>
  t(words(flowTarget.value === 'catalog' ? 'theCatalog' : 'everyDataset')),
)
const scopeOptions = computed(() =>
  flowTarget.value === 'dataset'
    ? [
        { value: 'all', label: t(words('everyDataset')) },
        { value: 'dataset', label: t(words('scope.dataset')) },
      ]
    : [
        { value: 'rule', label: t(words('scope.rule')) },
        { value: 'dataset', label: t(words('scope.dataset')) },
        { value: 'distribution', label: t(words('scope.distribution')) },
      ],
)
const datasetSearch = computed(() =>
  creating.value && form.scope === 'dataset' ? form.datasetId.trim() : '',
)
const knownDatasets = useAdminDatasets(datasetSearch)
const datasetChoices = computed(() =>
  (knownDatasets.data.value?.pages ?? []).flatMap((page) => page.items),
)
// A dataset binding of a flow that runs per distribution can cover only some of the dataset's
// distributions, by standard and nature.
const narrowsByMatch = computed(
  () =>
    form.scope === 'rule' ||
    (form.scope === 'dataset' && flowTarget.value === 'distribution'),
)
const knownTargets = useTestTargets(
  () => form.flow,
  () => creating.value && form.scope === 'distribution',
)
const startOptions = useBindings(
  () => ({ flow: form.flow }),
  () => creating.value && Boolean(form.flow),
)
const startChoices = computed(() => [
  { value: '', label: t(key('startNothing')) },
  ...(startOptions.data.value ?? []).map((item) => ({
    value: item.id,
    label: matchText(t, item),
  })),
])
const standardOptions = computed(() => [
  { value: '', label: t(words('anyStandard')) },
  ...standardNameValues.map((value) => ({
    value,
    label: t(standardKeys[value]),
  })),
])
const natureOptions = computed(() => [
  { value: '', label: t(words('anyNature')) },
  ...natureValues.map((value) => ({
    value,
    label: t(natureKeys[value]),
  })),
])
const title = computed(() => {
  if (creating.value) return t('backoffice.pipelines.titles.newBinding')
  const binding = existing.data.value
  return binding
    ? `${binding.flow} · ${matchText(t, binding)}`
    : t('backoffice.pipelines.titles.binding')
})
const tags = computed(() =>
  existing.data.value ? bindingTags(t, existing.data.value) : [],
)

function input(params: Record<string, unknown>): BindingInput {
  const schedule = scheduleFromParts(form.schedule) ?? null
  const pins = pinsToSave(scriptPins.value)
  const match = {
    ...(form.standard ? { standard: form.standard as never } : {}),
    ...(form.nature ? { nature: form.nature as never } : {}),
  }
  return {
    scope: form.scope,
    flow: form.flow,
    ...(narrowsByMatch.value ? { match } : {}),
    ...(form.scope === 'dataset' ? { datasetId: form.datasetId.trim() } : {}),
    ...(form.scope === 'distribution'
      ? { distributionId: form.distributionId.trim() }
      : {}),
    params,
    schedule,
    ...(pinNumber.value ? { pinnedRevision: pinNumber.value } : {}),
    ...(pins ? { scriptPins: pins } : {}),
    enabled: form.enabled,
    ...(existing.data.value ? { version: existing.data.value.version } : {}),
  }
}

watch(
  () => form.flow,
  (flow) => {
    if (!creating.value || !flow) return
    startFrom.value = ''
    fitScope(flowTarget.value)
  },
)
watch(flowTarget, (target) => fitScope(target))

// The scopes a flow can be bound with depend on what it runs for.
function fitScope(target: typeof flowTarget.value) {
  if (!creating.value || !target) return
  if (target === 'catalog') form.scope = 'all'
  else if (target === 'dataset') {
    if (form.scope !== 'dataset') form.scope = 'all'
  } else if (form.scope === 'all') form.scope = 'rule'
}

// The new binding starts from what another binding of the flow sets, and stays its own.
function copyFrom(bindingId: string) {
  startFrom.value = bindingId
  const source = (startOptions.data.value ?? []).find(
    (item) => item.id === bindingId,
  )
  if (!source) return
  form.schedule = scheduleParts(source.schedule)
  form.pin = source.pinnedRevision ? String(source.pinnedRevision) : ''
  scriptPins.value = pinChoices(source.scriptPins)
  states.value = paramStates(fields.value, source.params ?? {})
}

function problems() {
  if (!form.flow) return t(key('needFlow'))
  if (form.scope === 'dataset' && !form.datasetId.trim())
    return t(formKey('needDataset'))
  if (form.scope === 'distribution' && !form.distributionId.trim())
    return t(formKey('needDistribution'))
  if (scheduleProblem(form.schedule)) return t(formKey('fixSchedule'))
  return ''
}

async function submit() {
  message.value = ''
  failure.value = problems()
  if (failure.value) return
  if (paramsUnknown.value) {
    failure.value = t(formKey('waitParams'))
    return
  }
  const built = paramsToSave(
    t,
    Boolean(revision.data.value),
    fields.value,
    states.value,
    ownParams.value,
  )
  errors.value = built.errors
  if (Object.keys(built.errors).length) {
    failure.value = t(formKey('fixParams'))
    return
  }
  try {
    const saved = await save.mutateAsync({
      existing: existing.data.value,
      binding: input(built.params),
    })
    if (creating.value) {
      await router.replace(
        `/catalog/pipelines/bindings/${encodeURIComponent(saved.id)}`,
      )
      return
    }
    message.value = t(key('saved'), { version: saved.version })
  } catch (error) {
    failure.value = (error as Error).message
  }
}

const ownFlow = computed(
  () => existing.data.value?.flow ?? text(route.query.flow),
)
const bindingsList = computed(() => ({
  path: '/catalog/pipelines/bindings',
  ...(ownFlow.value ? { query: { flow: ownFlow.value } } : {}),
}))

async function confirmDelete() {
  try {
    await remove.mutateAsync(id.value)
  } catch {
    return
  }
  deleteDialog.value?.close()
  await router.replace(bindingsList.value)
}

function changed(values: Record<string, unknown> | undefined) {
  return values ? JSON.stringify(values) : ''
}
</script>

<template>
  <ListPage :title="title" :description="t(key('description'))">
    <RouterLink :to="bindingsList" class="text-body-sm font-bold underline">
      {{
        ownFlow
          ? t(key('bindingsOf'), { flow: ownFlow })
          : t(key('allBindings'))
      }}
    </RouterLink>

    <Alert v-if="creating && !canAuthor" tone="warning">
      {{ t(key('needsAuthor')) }}
    </Alert>

    <QueryState
      v-else
      :loading="!creating && existing.isPending.value"
      :error="creating ? null : existing.error.value"
      @retry="existing.refetch()"
    >
      <Alert v-if="existing.data.value?.orphan" tone="warning">
        {{
          t(
            key(
              existing.data.value.scope === 'dataset'
                ? 'orphanDataset'
                : 'orphanDistribution',
            ),
          )
        }}
      </Alert>
      <Alert v-if="!canAuthor" tone="info">{{ t(key('readOnly')) }}</Alert>

      <Alert v-if="message || failure" :tone="failure ? 'danger' : 'success'">
        {{ failure || message }}
      </Alert>

      <form
        class="flex flex-col gap-6"
        :aria-label="
          creating ? t(formKey('newLabel')) : t(formKey('editLabel'))
        "
        novalidate
        @submit.prevent="submit"
      >
        <fieldset
          class="border-line rounded-control flex flex-col gap-4 border p-4"
          :disabled="!canAuthor"
        >
          <legend class="text-title-sm px-1 font-bold">
            {{ t(key('whatItRunsFor')) }}
          </legend>
          <SelectField
            v-model="form.flow"
            :label="t(key('flow'))"
            required
            :options="flowOptions"
            :disabled="!creating"
          />
          <p v-if="!form.flow" class="text-body-sm text-ink-muted">
            {{ t(key('chooseFlowHint')) }}
          </p>
          <p v-else-if="!creating" class="text-body-lg font-bold">
            {{ existing.data.value ? matchText(t, existing.data.value) : '' }}
          </p>
          <template
            v-else-if="
              flowTarget === 'distribution' || flowTarget === 'dataset'
            "
          >
            <div class="flex flex-col gap-2">
              <span :id="`${pageId}-scope`" class="text-body font-bold">
                {{ t(formKey('appliesTo')) }}
              </span>
              <ChoiceChipGroup
                v-model="form.scope"
                :labelledby="`${pageId}-scope`"
                :options="scopeOptions"
              />
            </div>
            <template v-if="form.scope === 'dataset'">
              <TextField
                v-model="form.datasetId"
                :label="t(formKey('dataset'))"
                mono
                required
                :list="`${pageId}-datasets`"
                :hint="t(key('datasetHint'))"
              />
              <datalist :id="`${pageId}-datasets`">
                <option
                  v-for="item in datasetChoices"
                  :key="item.id"
                  :value="item.id"
                >
                  {{ item.detail.en?.title ?? item.id }}
                </option>
              </datalist>
            </template>
            <div
              v-if="narrowsByMatch"
              class="grid gap-4 md:grid-cols-2"
              data-testid="match-fields"
            >
              <SelectField
                v-model="form.standard"
                :label="t(formKey('standard'))"
                :options="standardOptions"
              />
              <SelectField
                v-model="form.nature"
                :label="t(formKey('nature'))"
                :options="natureOptions"
                :hint="
                  t(
                    key(
                      form.scope === 'dataset'
                        ? 'matchHintDataset'
                        : 'matchHintRule',
                    ),
                  )
                "
              />
            </div>
            <template v-else-if="form.scope === 'distribution'">
              <TextField
                v-model="form.distributionId"
                :label="t(formKey('distribution'))"
                mono
                required
                :list="`${pageId}-targets`"
                :hint="t(key('distributionHint'))"
              />
              <datalist :id="`${pageId}-targets`">
                <option
                  v-for="item in knownTargets.data.value ?? []"
                  :key="item.id"
                  :value="item.id"
                >
                  {{ item.title }}
                </option>
              </datalist>
            </template>
          </template>
          <p v-else class="text-body-lg font-bold">{{ targetWords }}</p>
          <SelectField
            v-if="creating && form.flow"
            :model-value="startFrom"
            :label="t(key('startFrom'))"
            :options="startChoices"
            :hint="t(key('startHint'))"
            @update:model-value="copyFrom"
          />
          <p v-if="!creating" class="text-body-sm text-ink-muted">
            {{ t(key('whichDecides')) }}
          </p>
          <span v-if="tags.length" class="flex flex-wrap gap-1">
            <Tag v-for="tag in tags" :key="tag.label" :tone="tag.tone">
              {{ tag.label }}
            </Tag>
          </span>
        </fieldset>

        <fieldset
          class="border-line rounded-control flex flex-col gap-4 border p-4"
          :disabled="!canAuthor"
        >
          <legend class="text-title-sm px-1 font-bold">
            {{ t(formKey('behaviour')) }}
          </legend>
          <div class="grid gap-4 md:grid-cols-2">
            <ScheduleField v-model="form.schedule" :disabled="!canAuthor" />
            <RevisionPin
              v-model="form.pin"
              :flow="form.flow"
              :disabled="!form.flow"
              :hint="t(formKey('pinHint'))"
            />
          </div>
          <div class="flex flex-col gap-2" data-testid="script-pin-section">
            <h3 class="font-bold">{{ t(key('scriptRevisions')) }}</h3>
            <p class="text-body-sm text-ink-muted">
              {{ t(key('scriptRevisionsHint')) }}
            </p>
            <p v-if="!form.flow" class="text-body-sm text-ink-muted">
              {{ t(key('chooseFlowScripts')) }}
            </p>
            <ScriptPins
              v-else
              v-model="scriptPins"
              :scripts="scriptsOfRevision"
              :disabled="!canAuthor"
            />
          </div>
          <Checkbox
            v-model="form.enabled"
            :label="t(formKey('enabled'))"
            :description="t(key('enabledHint'))"
          />
        </fieldset>

        <fieldset
          class="border-line rounded-control flex flex-col gap-4 border p-4"
          :disabled="!canAuthor"
        >
          <legend class="text-title-sm px-1 font-bold">
            {{ t(formKey('parameters')) }}
          </legend>
          <p v-if="!form.flow" class="text-body-sm text-ink-muted">
            {{ t(key('chooseFlowParams')) }}
          </p>
          <p
            v-else-if="revision.isPending.value"
            class="text-body-sm text-ink-muted"
          >
            {{ t(formKey('loadingParams')) }}
          </p>
          <div v-else-if="revision.error.value" class="flex flex-col gap-2">
            <p class="text-body-sm text-danger" role="alert">
              {{ revision.error.value.message }}
            </p>
            <Button size="xs" class="w-fit" @click="revision.refetch()">
              {{ t(key('loadParamsAgain')) }}
            </Button>
          </div>
          <template v-else>
            <p
              v-if="stale.length"
              class="text-body-sm text-warning"
              role="status"
            >
              {{ t(formKey('notDeclared'), { names: stale.join(', ') }) }}
            </p>
            <ParamsForm
              v-model="states"
              :fields="fields"
              :errors="errors"
              :scope-label="t(formKey('thisBinding'))"
              :disabled="!canAuthor"
            />
          </template>
        </fieldset>

        <div v-if="canAuthor" class="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="primary"
            :disabled="save.isPending.value || paramsUnknown"
            :loading="save.isPending.value"
          >
            {{
              save.isPending.value ? t(formKey('saving')) : t(formKey('save'))
            }}
          </Button>
          <Button
            v-if="!creating"
            variant="danger"
            @click="deleteDialog?.open()"
          >
            {{ t(key('deleteOpen')) }}
          </Button>
        </div>
      </form>

      <section
        v-if="!creating"
        aria-labelledby="history-heading"
        class="flex flex-col gap-2"
      >
        <h2 id="history-heading" class="text-title-sm font-bold">
          {{ t(key('history')) }}
        </h2>
        <QueryState
          :loading="history.isPending.value"
          :error="history.error.value"
          @retry="history.refetch()"
        >
          <p v-if="!history.data.value?.length" class="text-ink-muted">
            {{ t(key('noHistory')) }}
          </p>
          <ol v-else class="flex flex-col gap-2">
            <li
              v-for="(entry, index) in history.data.value"
              :key="index"
              class="border-line rounded-control text-body-sm border p-3"
            >
              <span class="font-bold">{{ entry.action }}</span>
              {{
                t(key('historyBy'), {
                  writer: entry.writer,
                  kind: entry.writerKind,
                  at: when(entry.at),
                })
              }}
              <span
                v-if="entry.before"
                class="text-caption block break-all font-mono"
              >
                {{ t(key('before')) }} {{ changed(entry.before) }}
              </span>
              <span
                v-if="entry.after"
                class="text-caption block break-all font-mono"
              >
                {{ t(key('after')) }} {{ changed(entry.after) }}
              </span>
            </li>
          </ol>
        </QueryState>
      </section>

      <ConfirmDialog
        v-if="canAuthor && !creating"
        ref="deleteDialog"
        :title="t(key('deleteTitle'), { name: title })"
        :description="t(key('deleteDescription'))"
        :confirm-label="t(formKey('delete'))"
        :pending="remove.isPending.value"
        :error="remove.error.value?.message"
        @confirm="confirmDelete"
      />
    </QueryState>
  </ListPage>
</template>
