<script setup lang="ts">
import {
  ActionMenu,
  Alert,
  Breadcrumb,
  Button,
  PageHeader,
  Tag,
  Toggle,
  type ActionMenuItem,
} from 'opendatahub-vue-design'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useRoles } from '../../composables/use-roles.ts'
import { setName } from '../../flowdoc/index.ts'
import { errorText } from '../../api/error-text.ts'
import { problemsOf } from '../../composables/engine-problems.ts'
import type { Flow, ValidationProblem } from '../../composables/engine-types.ts'
import {
  useActivateFlow,
  useDeactivateFlow,
  useBindings,
  useFlow,
  useFlowRevision,
  useScripts,
  useStepTypes,
  validateFlowText,
} from '../../composables/use-engine.ts'
import {
  flowTemplate,
  useFlowEditor,
} from '../../composables/use-flow-editor.ts'
import { useRunView } from '../../composables/use-run-view.ts'
import FlowCanvas from '../../components/pipelines/canvas/FlowCanvas.vue'
import { TRIGGER_ID } from '../../components/pipelines/canvas/model.ts'
import { triggerSummary } from '../../components/pipelines/canvas/trigger.ts'
import {
  runLink,
  shortId,
  defaultStep,
} from '../../components/pipelines/engine.ts'
import {
  runStatusText,
  runTones,
} from '../../components/pipelines/flowedit/run-text.ts'
import ExecutionsView from '../../components/pipelines/flowedit/ExecutionsView.vue'
import FlowActivateDialog from '../../components/pipelines/flowedit/FlowActivateDialog.vue'
import FlowDeactivateDialog from '../../components/pipelines/flowedit/FlowDeactivateDialog.vue'
import FlowRevisions from '../../components/pipelines/flowedit/FlowRevisions.vue'
import ModalPanel from '../../components/pipelines/flowedit/ModalPanel.vue'
import PaneTabs from '../../components/pipelines/flowedit/PaneTabs.vue'
import SaveDialog from '../../components/pipelines/flowedit/SaveDialog.vue'
import TestFlowButton from '../../components/pipelines/flowedit/TestFlowButton.vue'
import TriggerPanel from '../../components/pipelines/flowedit/TriggerPanel.vue'
import YamlPane from '../../components/pipelines/flowedit/YamlPane.vue'
import {
  FlowSettingsForm,
  ProblemsList,
  useFlowValidation,
  type MappedProblem,
} from '../../components/pipelines/forms/index.ts'
import NodeDetails from '../../components/pipelines/ndv/NodeDetails.vue'
import FlowPauseSwitch from '../../components/pipelines/pause/FlowPauseSwitch.vue'
import DiffPane from '../../components/pipelines/script/DiffPane.vue'
import TestRunPanel from '../../components/pipelines/testrun/TestRunPanel.vue'
import QueryState from '../../components/QueryState.vue'
import {
  flowEditUrl,
  nodeSelection,
  selectedNode,
  type FlowEditPanel,
} from './flow-edit.url.ts'

const { can } = useRoles()
const { t } = useMessages()

type Modal =
  | ''
  | Exclude<FlowEditPanel, 'node'>
  | 'settings'
  | 'test'
  | 'changes'
  | 'problems'
const localModals: Modal[] = ['settings', 'test', 'changes', 'problems']

const tabs = computed(() => [
  { id: 'editor', label: t('backoffice.pipelines.flowEditor.tabs.editor') },
  {
    id: 'executions',
    label: t('backoffice.pipelines.flowEditor.tabs.executions'),
  },
])

const nameShape = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const route = useRoute()
const router = useRouter()
const creating = computed(() => route.path.endsWith('/flows/new'))
const canAuthor = computed(() => can('pipeline-author'))

const editor = useFlowEditor(() => name.value)
const flowName = computed(() => {
  const named = editor.doc.value.definition?.name
  return typeof named === 'string' ? named.trim() : ''
})
const name = computed(() =>
  creating.value ? flowName.value : String(route.params.flow ?? ''),
)

const detail = useFlow(name, () => !creating.value)
const flow = computed(() => detail.data.value?.flow)
const latest = useFlowRevision(name, () =>
  creating.value ? undefined : flow.value?.latestRevision,
)
const stepTypes = useStepTypes()
const scriptList = useScripts()
const bindings = useBindings(
  () => ({ flow: name.value }),
  () => !creating.value && Boolean(name.value),
)
const types = computed(() => stepTypes.data.value ?? [])
const scripts = computed(() => scriptList.data.value ?? [])
const scriptNames = computed(() => scripts.value.map((script) => script.name))
const trigger = computed(() =>
  triggerSummary(t, bindings.data.value ?? [], editor.shown.value.definition),
)
const target = computed(() => flow.value?.target ?? 'distribution')

let started = false
watch(
  () => latest.data.value,
  (revision) => {
    if (started || !revision) return
    started = true
    editor.load(revision)
  },
  { immediate: true },
)
watch(
  creating,
  (now) => {
    if (!now || started) return
    started = true
    editor.load({ content: flowTemplate })
  },
  { immediate: true },
)
watch(
  () => route.params.flow,
  (now, before) => {
    if (before !== undefined && now !== before && !creating.value)
      started = false
  },
)

const validation = useFlowValidation(editor.doc, {
  t,
  validate: validateFlowText,
  enabled: () => editor.loaded.value && !editor.broken.value,
})

const syntaxProblems = computed<MappedProblem[]>(() =>
  editor.doc.value.syntaxProblems.map((problem) => ({
    path: '',
    message: problem.say
      ? t(problem.say.key, problem.say.params)
      : problem.message,
    line: problem.line,
    column: problem.column,
    scope: 'flow',
    stepId: null,
    field: '',
  })),
)
const problems = computed<MappedProblem[]>(() => {
  if (editor.broken.value) return syntaxProblems.value
  const seen = new Set<string>()
  return [...validation.problems.value, ...editor.rejected.value].filter(
    (problem) => {
      const key = `${problem.path}\u0000${problem.message}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    },
  )
})
const problemCounts = computed(() => {
  const counts: Record<string, number> = {}
  for (const problem of problems.value) {
    if (problem.stepId)
      counts[problem.stepId] = (counts[problem.stepId] ?? 0) + 1
  }
  return counts
})
const yamlProblems = computed<ValidationProblem[]>(() =>
  problems.value.flatMap((problem) =>
    problem.line === null
      ? []
      : [
          {
            path: problem.path,
            message: problem.message,
            line: problem.line,
            ...(problem.column === null ? {} : { column: problem.column }),
          },
        ],
  ),
)

const title = computed(() =>
  creating.value ? t('backoffice.pipelines.titles.newFlow') : name.value,
)
const trail = computed(() => [
  {
    label: t('backoffice.pipelines.titles.flows'),
    href: '/catalog/pipelines/flows',
  },
  { label: title.value },
])
const flowLabel = computed(
  () => name.value || t('backoffice.pipelines.flowEditor.theNewFlow'),
)
const waiting = computed(
  () =>
    !creating.value &&
    !detail.error.value &&
    (detail.isPending.value || (latest.isPending.value && !started)),
)
const loadError = computed(
  () => detail.error.value ?? (started ? null : latest.error.value),
)
const locked = computed(() => !canAuthor.value || editor.broken.value)

const url = useUrlState(flowEditUrl, { router })
const runStepCleared = ref(false)
const selected = computed(() => selectedNode(url.state.value) || runStep.value)
const view = computed({
  get: () =>
    creating.value && url.state.value.view === 'executions'
      ? 'editor'
      : url.state.value.view,
  set: (value) => url.set({ view: value }),
})
const execution = url.model('execution')
const localModal = ref<Modal>('')
const modal = computed<Modal>({
  get() {
    const panel = url.state.value.panel
    // A flow that is not stored yet has no revisions.
    const shown = panel === 'revisions' && creating.value ? undefined : panel
    return localModal.value || (shown && shown !== 'node' ? shown : '')
  },
  set(next) {
    localModal.value = localModals.includes(next) ? next : ''
    if (next && !localModals.includes(next)) {
      url.set({ panel: next as FlowEditPanel })
    } else if (url.state.value.panel && url.state.value.panel !== 'node') {
      url.set({ panel: undefined })
    }
  },
})
const ndvStep = computed({
  get: () => (url.state.value.panel === 'node' ? selected.value : ''),
  set(id) {
    if (id) url.set({ sel: nodeSelection(id), panel: 'node' })
    else if (url.state.value.panel === 'node') url.set({ panel: undefined })
  },
})
const yaml = ref<InstanceType<typeof YamlPane>>()
const canvas = ref<InstanceType<typeof FlowCanvas>>()
const saveDialog = ref<InstanceType<typeof SaveDialog>>()
const messageError = ref('')
const nameError = ref('')
const shell = ref<HTMLElement>()
const height = ref('')

// The editor takes the height its container leaves it below its own top edge, so it does not
// depend on what the layout puts above it or on the padding the layout gives its content.
function fit() {
  const element = shell.value
  if (!element) return
  const container = element.parentElement
  const padding = container
    ? Number.parseFloat(getComputedStyle(container).paddingBottom) || 0
    : 0
  const top = element.getBoundingClientRect().top
  height.value = `${Math.max(640, window.innerHeight - top - padding)}px`
}

let layoutWatch: ResizeObserver | undefined

onMounted(() => {
  fit()
  window.addEventListener('resize', fit)
  window.addEventListener('beforeunload', leaving)
  if (typeof ResizeObserver !== 'undefined') {
    layoutWatch = new ResizeObserver(fit)
    layoutWatch.observe(document.body)
    if (shell.value?.parentElement)
      layoutWatch.observe(shell.value.parentElement)
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', fit)
  window.removeEventListener('beforeunload', leaving)
  layoutWatch?.disconnect()
})

function select(id: string) {
  if (!id) runStepCleared.value = true
  url.set({ sel: nodeSelection(id) })
}

// A double click or Enter: a step opens the node details, the trigger its bindings.
function openNode(id: string) {
  if (id === TRIGGER_ID) {
    url.set({ sel: nodeSelection(id), panel: 'trigger' })
    return
  }
  if (editor.shown.value.graph.has(id)) {
    url.set({ sel: nodeSelection(id), panel: 'node' })
    return
  }
  select(id)
}

function openModal(next: Modal) {
  modal.value = next
}

function closeModal() {
  modal.value = ''
}

const menuItems = computed<ActionMenuItem[]>(() => [
  {
    value: 'settings',
    label: t('backoffice.pipelines.flowEditor.menu.settings'),
  },
  { value: 'code', label: t('backoffice.pipelines.flowEditor.menu.code') },
  {
    value: 'problems',
    label: problems.value.length
      ? t('backoffice.pipelines.flowEditor.menu.problemsCount', {
          count: problems.value.length,
        })
      : t('backoffice.pipelines.flowEditor.menu.problems'),
  },
  ...(creating.value
    ? []
    : [
        {
          value: 'revisions',
          label: t('backoffice.pipelines.flowEditor.menu.revisions'),
        },
      ]),
  {
    value: 'download',
    label: t('backoffice.pipelines.flowEditor.menu.download'),
  },
])

function chooseMenu(id: string) {
  if (id === 'download') {
    download()
    return
  }
  openModal(id as Modal)
}

function download() {
  const blob = new Blob([editor.doc.value.text], { type: 'text/yaml' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `${name.value || 'flow'}.yaml`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 0)
}

async function pick(problem: MappedProblem) {
  if (problem.line === null) {
    if (problem.stepId && editor.shown.value.graph.has(problem.stepId)) {
      localModal.value = ''
      openNode(problem.stepId)
    } else {
      modal.value = ''
    }
    return
  }
  modal.value = 'code'
  await nextTick()
  yaml.value?.goTo({ line: problem.line, column: problem.column })
}

// A step that no longer exists closes its details.
watch(
  () => editor.shown.value,
  (shown) => {
    if (
      selected.value &&
      selected.value !== TRIGGER_ID &&
      !shown.graph.has(selected.value)
    )
      url.set(
        {
          sel: undefined,
          ...(url.state.value.panel === 'node' ? { panel: undefined } : {}),
        },
        { history: 'replace' },
      )
  },
)

function askToSave() {
  messageError.value = ''
  nameError.value = ''
  saveDialog.value?.open()
}

async function submit(input: { message: string; name: string }) {
  messageError.value = ''
  nameError.value = ''
  if (editor.broken.value) {
    messageError.value = t('backoffice.pipelines.flowEditor.brokenYaml')
    return
  }
  if (creating.value) {
    const typed = input.name.trim()
    if (!nameShape.test(typed)) {
      nameError.value = t('backoffice.pipelines.flowEditor.nameInvalid', {
        example: 'parking-stations',
      })
      return
    }
    if (typed !== flowName.value)
      editor.setDoc(setName(editor.doc.value, typed))
  }
  if (!input.message.trim()) {
    messageError.value = t('backoffice.pipelines.flowEditor.messageRequired')
    return
  }
  const stored = await editor.save(input.message.trim(), name.value)
  if (!stored) {
    saveDialog.value?.close()
    return
  }
  saveDialog.value?.close()
  if (creating.value)
    await router.replace(
      `/catalog/pipelines/flows/${encodeURIComponent(stored.flow)}/edit`,
    )
}

function restore(input: { revision: number; content: string }) {
  editor.restore(input.content, input.revision)
  modal.value = 'code'
  void nextTick(() => yaml.value?.focus())
}

const activate = useActivateFlow()
const dialog = ref<InstanceType<typeof FlowActivateDialog>>()
const targetRevision = ref(1)
const targetMessage = ref('')
const activationDone = ref<Flow>()
const activationProblems = ref<ValidationProblem[]>([])
const activationError = ref('')

async function askToActivate(revision: number) {
  targetRevision.value = revision
  const active = flow.value?.activeRevision
  targetMessage.value = t(
    active !== undefined && revision < active
      ? 'backoffice.pipelines.flowEditor.activate.defaultRollback'
      : 'backoffice.pipelines.flowEditor.activate.defaultActivate',
    { revision },
  )
  activationDone.value = undefined
  activationProblems.value = []
  activationError.value = ''
  // The revisions panel is a native modal dialog, which makes the page behind it, the activation
  // dialog included, unreachable.
  modal.value = ''
  await nextTick()
  dialog.value?.open()
}

async function confirmActivation(input: { message: string; force: boolean }) {
  activationError.value = ''
  try {
    activationDone.value = await activate.mutateAsync({
      name: name.value,
      revision: targetRevision.value,
      message: input.message,
      force: input.force,
    })
    activationProblems.value = []
  } catch (error) {
    activationProblems.value = problemsOf(error)
    activationError.value = errorText(error, t)
  }
}

const deactivate = useDeactivateFlow()
const deactivateDialog = ref<InstanceType<typeof FlowDeactivateDialog>>()
const deactivated = ref(false)
const deactivationError = ref('')

async function askToDeactivate() {
  deactivated.value = false
  deactivationError.value = ''
  deactivate.reset()
  await nextTick()
  deactivateDialog.value?.open()
}

async function confirmDeactivation(input: { message: string }) {
  deactivationError.value = ''
  try {
    await deactivate.mutateAsync({ name: name.value, message: input.message })
    deactivated.value = true
  } catch (error) {
    deactivationError.value = errorText(error, t)
  }
}

// The revision on show is the active one, or it can be made so. The switch turns the flow on with
// the revision on show, and off with a confirmation that says what stops.
const shownRevision = computed(() => editor.base.value.revision)
const isActive = computed(
  () =>
    shownRevision.value !== undefined &&
    flow.value?.activeRevision === shownRevision.value,
)
const canActivateShown = computed(
  () =>
    canAuthor.value &&
    !creating.value &&
    shownRevision.value !== undefined &&
    !isActive.value &&
    !editor.dirty.value,
)
const canDeactivate = computed(
  () =>
    canAuthor.value &&
    !creating.value &&
    flow.value?.activeRevision !== undefined,
)
const canToggle = computed(() =>
  isActive.value ? canDeactivate.value : canActivateShown.value,
)
const activeTitle = computed(() => {
  if (isActive.value)
    return canDeactivate.value
      ? t('backoffice.pipelines.flowEditor.active.deactivateThis')
      : t('backoffice.pipelines.flowEditor.active.deactivateNeedsRole')
  if (editor.dirty.value)
    return t('backoffice.pipelines.flowEditor.active.saveFirst')
  if (!canAuthor.value)
    return t('backoffice.pipelines.flowEditor.active.activateNeedsRole')
  return t('backoffice.pipelines.flowEditor.active.activateRevision', {
    revision: shownRevision.value ?? '',
  })
})

function toggleActive() {
  if (isActive.value) {
    if (canDeactivate.value) void askToDeactivate()
    return
  }
  if (canActivateShown.value && shownRevision.value !== undefined)
    void askToActivate(shownRevision.value)
}

const overlayRun = url.model('run')
const runView = useRunView(overlayRun)
const stream = runView.stream
const run = runView.run
const statuses = runView.statuses

// A run put on the canvas highlights the step that needs a look: the first that failed. It is
// shown, not written, so the step a link names stays selected, and a deselect on the canvas
// clears it until another run arrives.
const runStep = computed(() => {
  const value = run.value
  const step = value && !runStepCleared.value ? defaultStep(value) : ''
  return step &&
    editor.shown.value.graph.has(step) &&
    url.state.value.panel !== 'node'
    ? step
    : ''
})
watch(
  () => run.value?.id,
  () => {
    runStepCleared.value = false
  },
)

function showRun(id: string) {
  overlayRun.value = id
}

function testStarted(started: { id: string }) {
  const panel = url.state.value.panel
  localModal.value = ''
  url.set({
    run: started.id,
    ...(panel && panel !== 'node' ? { panel: undefined } : {}),
  })
}

function debugRun(id: string) {
  url.set({ run: id, view: 'editor' })
}

function leaving(event: BeforeUnloadEvent) {
  if (!editor.dirty.value) return
  event.preventDefault()
}

onBeforeRouteLeave(() => {
  if (!editor.dirty.value || !canAuthor.value) return true
  return window.confirm(t('backoffice.pipelines.flowEditor.leave'))
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <PageHeader :title="title">
      <template #breadcrumb>
        <Breadcrumb
          :items="trail"
          size="sm"
          :label="t('backoffice.editor.breadcrumb')"
        />
      </template>
    </PageHeader>
    <div
      ref="shell"
      class="bg-surface flex min-h-0 flex-col"
      :style="{ height }"
      data-testid="flow-editor"
    >
      <div v-if="waiting || loadError" class="p-4">
        <QueryState
          :loading="waiting"
          :error="loadError"
          @retry="detail.refetch()"
        />
      </div>
      <template v-else>
        <header
          class="border-line flex flex-wrap items-center gap-x-3 gap-y-2 border-b py-2"
          data-testid="flow-toolbar"
        >
          <div class="flex min-w-0 items-center gap-3">
            <Button
              v-if="!creating"
              size="xs"
              data-testid="revisions-button"
              @click="openModal('revisions')"
            >
              <span data-testid="base">
                <template v-if="editor.base.value.revision !== undefined">
                  {{
                    t('backoffice.pipelines.flowEditor.base.from', {
                      revision: editor.base.value.revision,
                    })
                  }}
                </template>
                <template v-else>
                  {{ t('backoffice.pipelines.flowEditor.base.notStored') }}
                </template>
              </span>
              <span class="sr-only">
                {{ t('backoffice.pipelines.flowEditor.base.history') }}
              </span>
            </Button>
            <button
              v-if="editor.dirty.value"
              type="button"
              class="rounded-control"
              data-testid="dirty"
              @click="openModal('changes')"
            >
              <Tag tone="warning">
                {{ t('backoffice.pipelines.flowEditor.unsaved') }}
              </Tag>
              <span class="sr-only">
                {{ t('backoffice.pipelines.flowEditor.showChanges') }}
              </span>
            </button>
            <button
              v-if="problems.length"
              type="button"
              class="rounded-control"
              data-testid="problems-button"
              @click="openModal('problems')"
            >
              <Tag tone="danger">
                {{
                  t(
                    problems.length === 1
                      ? 'backoffice.pipelines.flowEditor.problemsOne'
                      : 'backoffice.pipelines.flowEditor.problems',
                    { count: problems.length },
                  )
                }}
              </Tag>
              <span class="sr-only">
                {{ t('backoffice.pipelines.flowEditor.showProblems') }}
              </span>
            </button>
          </div>
          <div class="ml-auto flex flex-wrap items-center gap-3">
            <span
              v-if="!creating"
              class="text-body inline-flex items-center gap-2 font-bold"
              data-testid="active-state"
            >
              <span :title="activeTitle" class="inline-flex">
                <Toggle
                  :model-value="isActive"
                  :label="t('backoffice.pipelines.flowEditor.active.label')"
                  :disabled="!canToggle"
                  data-testid="activate-toggle"
                  @update:model-value="toggleActive"
                />
              </span>
              <span data-testid="active-badge">
                <template v-if="isActive">
                  {{
                    t('backoffice.pipelines.flowEditor.active.active', {
                      revision: flow?.activeRevision ?? '',
                    })
                  }}
                </template>
                <template v-else-if="flow?.activeRevision !== undefined">
                  {{
                    t('backoffice.pipelines.flowEditor.active.activeIs', {
                      revision: flow.activeRevision,
                    })
                  }}
                </template>
                <template v-else>
                  {{ t('backoffice.pipelines.flowEditor.active.inactive') }}
                </template>
              </span>
              <Button
                v-if="canDeactivate && !isActive"
                size="xs"
                data-testid="deactivate-button"
                @click="askToDeactivate"
              >
                {{ t('backoffice.pipelines.flowEditor.active.deactivate') }}
              </Button>
            </span>
            <FlowPauseSwitch
              v-if="!creating"
              :flow="name"
              :caption="t('backoffice.pipelines.flowEditor.runsCaption')"
            />
            <Button
              v-if="canAuthor"
              variant="primary"
              size="sm"
              :disabled="
                editor.saving.value || (!editor.dirty.value && !creating)
              "
              data-testid="save-button"
              @click="askToSave"
            >
              {{ t('common.save') }}
            </Button>
            <span data-testid="more-menu">
              <ActionMenu
                :label="t('backoffice.pipelines.flowEditor.menu.label')"
                :items="menuItems"
                orientation="horizontal"
                @select="chooseMenu"
              />
            </span>
          </div>
        </header>

        <div class="border-line flex items-end justify-between gap-2 border-b">
          <PaneTabs
            v-model="view"
            :label="t('backoffice.pipelines.flowEditor.tabs.label')"
            id-base="flow-view"
            :tabs="creating ? tabs.slice(0, 1) : tabs"
          />
        </div>

        <div class="flex flex-col gap-2 empty:hidden">
          <Alert v-if="!canAuthor" class="mt-2" data-testid="read-only">
            {{ t('backoffice.pipelines.flowEditor.readOnly') }}
          </Alert>
          <Alert
            v-if="editor.stale.value"
            tone="warning"
            :title="t('backoffice.pipelines.flowEditor.stale.title')"
            class="mt-2"
            data-testid="stale"
          >
            <p>
              {{
                t('backoffice.pipelines.flowEditor.stale.body', {
                  revision: editor.stale.value.revision,
                  author: editor.stale.value.author,
                  base: editor.base.value.revision ?? '',
                })
              }}
            </p>
            <div class="mt-2 flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                data-testid="reapply"
                @click="editor.reapply()"
              >
                {{ t('backoffice.pipelines.flowEditor.stale.reapply') }}
              </Button>
              <Button
                size="sm"
                data-testid="take-newer"
                @click="editor.takeNewer()"
              >
                {{
                  t('backoffice.pipelines.flowEditor.stale.takeNewer', {
                    revision: editor.stale.value.revision,
                  })
                }}
              </Button>
            </div>
          </Alert>
          <Alert
            v-if="editor.notice.value"
            :tone="
              editor.notice.value.tone === 'warning' ? 'warning' : 'success'
            "
            class="mt-2"
            data-testid="notice"
          >
            {{ t(editor.notice.value.key, editor.notice.value.params) }}
          </Alert>
          <Alert
            v-if="editor.failure.value && !editor.stale.value"
            tone="danger"
            :title="
              editor.rejected.value.length
                ? t('backoffice.pipelines.flowEditor.notStored')
                : undefined
            "
            class="mt-2"
            data-testid="failure"
          >
            <p>{{ errorText(editor.failure.value, t) }}</p>
            <p v-if="editor.rejected.value.length" class="mt-1">
              {{ t('backoffice.pipelines.flowEditor.problemsListed') }}
            </p>
          </Alert>
          <Alert
            v-if="editor.broken.value"
            tone="warning"
            :title="t('backoffice.pipelines.flowEditor.broken.title')"
            class="mt-2"
            data-testid="broken"
          >
            <p>
              {{
                t('backoffice.pipelines.flowEditor.broken.body', {
                  detail: syntaxProblems[0]?.message ?? '',
                  line: editor.doc.value.syntaxProblems[0]?.line ?? '',
                })
              }}
            </p>
          </Alert>
        </div>

        <div
          v-show="view === 'editor'"
          id="flow-view-panel-editor"
          role="tabpanel"
          aria-labelledby="flow-view-tab-editor"
          class="relative flex min-h-[24rem] min-w-0 flex-1"
          data-testid="panes"
        >
          <div class="min-w-0 flex-1 py-3" data-testid="pane-canvas">
            <FlowCanvas
              ref="canvas"
              fill
              :flow="editor.shown.value"
              :step-types="types"
              :scripts="scripts"
              :readonly="locked"
              :statuses="statuses"
              :selected="selected"
              :trigger="trigger"
              :problems="problemCounts"
              :label="
                t('backoffice.pipelines.flowEditor.canvasOf', {
                  flow: flowLabel,
                })
              "
              @update:flow="editor.setDoc($event)"
              @select="select"
              @open="openNode"
            >
              <template #overlay>
                <div
                  v-if="run"
                  class="border-line bg-surface text-body rounded-control pointer-events-auto flex flex-wrap items-center gap-2 border px-3 py-1.5 shadow-[0_6px_16px_rgb(var(--color-ink)/0.12)]"
                  data-testid="run-overlay"
                >
                  <span
                    data-testid="test-run-result"
                    class="flex flex-wrap items-center gap-2"
                  >
                    {{ t('backoffice.pipelines.flowEditor.overlay.run') }}
                    <span class="font-mono">{{ shortId(run.id) }}</span>
                    <Tag :tone="runTones[run.status]">{{
                      runStatusText(t, run.status)
                    }}</Tag>
                    <Tag v-if="run.mode === 'dry-run'" tone="outline">
                      {{ t('backoffice.pipelines.runs.tags.dryRun') }}
                    </Tag>
                  </span>
                  <RouterLink :to="runLink(run.id)">
                    {{ t('backoffice.pipelines.flowEditor.overlay.open')
                    }}<span class="sr-only">
                      {{
                        t('backoffice.pipelines.flowEditor.overlay.openSuffix')
                      }}</span
                    >
                  </RouterLink>
                  <Button
                    size="xs"
                    data-testid="clear-run"
                    @click="showRun('')"
                  >
                    {{ t('backoffice.pipelines.flowEditor.overlay.clear')
                    }}<span class="sr-only">
                      {{
                        t('backoffice.pipelines.flowEditor.overlay.clearSuffix')
                      }}</span
                    >
                  </Button>
                </div>
              </template>
              <template #bottom>
                <TestFlowButton
                  v-if="canAuthor && !creating"
                  :flow="name"
                  :target="target"
                  :doc="editor.doc.value"
                  :syntax-error="editor.broken.value"
                  :run="run"
                  @started="testStarted"
                  @more="openModal('test')"
                />
              </template>
            </FlowCanvas>
          </div>
        </div>
        <div
          v-if="view === 'executions' && !creating"
          id="flow-view-panel-executions"
          role="tabpanel"
          aria-labelledby="flow-view-tab-executions"
          class="flex min-h-0 flex-1"
        >
          <ExecutionsView
            v-model:execution="execution"
            :flow="name"
            @debug="debugRun"
          />
        </div>

        <NodeDetails
          v-if="ndvStep && editor.shown.value.graph.has(ndvStep)"
          :flow="editor.shown.value"
          :flow-name="name"
          :step-id="ndvStep"
          :step-types="types"
          :scripts="scriptNames"
          :problems="problems"
          :readonly="locked"
          :can-author="canAuthor"
          :target="target"
          :run="run"
          :step-runs="runView.stepRuns.value"
          :entries="stream.entries.value"
          :state="stream.state.value"
          :error="stream.error.value"
          :dropped="stream.dropped.value"
          :progress="stream.progress.value"
          :can-download="can('pipeline-operator')"
          :now="runView.now.value"
          @update:flow="editor.setDoc($event)"
          @select="openNode"
          @tested="testStarted"
          @close="ndvStep = ''"
        />

        <ModalPanel
          v-if="modal === 'trigger'"
          size="lg"
          :title="t('backoffice.pipelines.flowEditor.trigger.title')"
          :subtitle="t('backoffice.pipelines.flowEditor.trigger.subtitle')"
          @close="closeModal"
        >
          <TriggerPanel
            :flow="name"
            :target="target"
            :definition="editor.shown.value.definition"
            :can-author="canAuthor"
          />
        </ModalPanel>
        <ModalPanel
          v-else-if="modal === 'settings'"
          :title="t('backoffice.pipelines.flowEditor.menu.settings')"
          :subtitle="t('backoffice.pipelines.flowEditor.settingsSubtitle')"
          size="lg"
          @close="closeModal"
        >
          <fieldset :disabled="locked" class="min-w-0">
            <FlowSettingsForm
              :flow="editor.shown.value"
              :problems="problems"
              @update:flow="editor.setDoc($event)"
            />
          </fieldset>
        </ModalPanel>
        <ModalPanel
          v-else-if="modal === 'code'"
          size="full"
          :title="t('backoffice.pipelines.flowEditor.menu.code')"
          :subtitle="
            t('backoffice.pipelines.flowEditor.code.subtitle', {
              flow: flowLabel,
            })
          "
          @close="closeModal"
        >
          <template #actions>
            <Button size="sm" @click="yaml?.find()">
              {{ t('backoffice.pipelines.flowEditor.code.find') }}
            </Button>
          </template>
          <YamlPane
            ref="yaml"
            :model-value="editor.doc.value.text"
            :label="
              t('backoffice.pipelines.flowEditor.code.label', {
                flow: flowLabel,
              })
            "
            :read-only="!canAuthor"
            :problems="yamlProblems"
            @update:model-value="editor.setText($event)"
            @save="canAuthor && askToSave()"
          />
          <p class="text-ink-muted text-body mt-2">
            {{ t('backoffice.pipelines.flowEditor.code.keysFind') }}
            <template v-if="canAuthor">
              {{ t('backoffice.pipelines.flowEditor.code.keysSave') }}
            </template>
            {{ t('backoffice.pipelines.flowEditor.code.keysLeave') }}
            {{
              t('backoffice.pipelines.flowEditor.code.layout', {
                section: 'layout',
              })
            }}
          </p>
        </ModalPanel>
        <ModalPanel
          v-else-if="modal === 'revisions'"
          size="lg"
          :title="t('backoffice.pipelines.flowEditor.menu.revisions')"
          :subtitle="t('backoffice.pipelines.flowEditor.revisions.subtitle')"
          @close="closeModal"
        >
          <FlowRevisions
            :name="name"
            :can-author="canAuthor"
            @restore="restore"
            @activate="askToActivate"
          />
        </ModalPanel>
        <ModalPanel
          v-else-if="modal === 'changes'"
          size="lg"
          :title="t('backoffice.pipelines.flowEditor.changes.title')"
          :subtitle="t('backoffice.pipelines.flowEditor.changes.subtitle')"
          @close="closeModal"
        >
          <DiffPane
            :original="editor.base.value.content"
            :modified="editor.doc.value.text"
            :original-label="
              editor.base.value.revision !== undefined
                ? t('backoffice.pipelines.words.revisionNumber', {
                    revision: editor.base.value.revision,
                  })
                : t('backoffice.pipelines.flowEditor.changes.template')
            "
            :modified-label="t('backoffice.pipelines.flowEditor.changes.yours')"
          />
          <div v-if="canAuthor" class="mt-3">
            <Button
              size="sm"
              :disabled="!editor.dirty.value"
              @click="editor.discard()"
            >
              {{ t('backoffice.editor.discard') }}
            </Button>
          </div>
        </ModalPanel>
        <ModalPanel
          v-else-if="modal === 'problems'"
          :title="t('backoffice.pipelines.flowEditor.menu.problems')"
          :subtitle="t('backoffice.pipelines.flowEditor.problemsSubtitle')"
          @close="closeModal"
        >
          <ProblemsList
            :problems="problems"
            :valid="editor.broken.value ? false : validation.valid.value"
            :pending="validation.pending.value"
            :stale="validation.stale.value"
            :failure="validation.failure.value"
            @select="pick"
          />
        </ModalPanel>
        <ModalPanel
          v-else-if="modal === 'test'"
          size="lg"
          :title="t('backoffice.pipelines.flowEditor.test.title')"
          :subtitle="t('backoffice.pipelines.flowEditor.test.subtitle')"
          @close="closeModal"
        >
          <TestRunPanel
            :flow="name"
            :target="target"
            :doc="editor.doc.value"
            :syntax-error="editor.broken.value"
            :last="overlayRun || undefined"
            @started="testStarted"
          />
        </ModalPanel>

        <SaveDialog
          ref="saveDialog"
          :creating="creating"
          :name="flowName"
          :saving="editor.saving.value"
          :message-error="messageError"
          :name-error="nameError"
          :base="editor.base.value.revision"
          @submit="submit"
        />
        <FlowDeactivateDialog
          v-if="flow"
          ref="deactivateDialog"
          :flow="name"
          :active-revision="flow.activeRevision"
          :pending="deactivate.isPending.value"
          :error="deactivationError"
          :done="deactivated"
          @confirm="confirmDeactivation"
        />
        <FlowActivateDialog
          v-if="flow"
          ref="dialog"
          :flow="name"
          :revision="targetRevision"
          :active-revision="flow.activeRevision"
          :initial-message="targetMessage"
          :pending="activate.isPending.value"
          :error="activationError"
          :problems="activationProblems"
          :done="activationDone"
          @confirm="confirmActivation"
        />
      </template>
    </div>
  </div>
</template>
