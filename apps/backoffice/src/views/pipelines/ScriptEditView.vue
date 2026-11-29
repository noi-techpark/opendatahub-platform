<script setup lang="ts">
import {
  ActionBar,
  Alert,
  Breadcrumb,
  Button,
  PageHeader,
  Panel,
  Tabs,
  Tag,
  type TabItem,
} from 'opendatahub-vue-design'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useRoles } from '../../composables/use-roles.ts'
import {
  useActivateScript,
  useScript,
  useScriptRevisionSource,
} from '../../composables/use-engine.ts'
import type { ValidationProblem } from '../../composables/engine-types.ts'
import { useScriptEditor } from '../../composables/use-script-editor.ts'
import { errorText } from '../../api/error-text.ts'
import TextField from '../../components/form/TextField.vue'
import ActivateDialog from '../../components/pipelines/script/ActivateDialog.vue'
import CodeEditor from '../../components/pipelines/script/CodeEditor.vue'
import DiffPane from '../../components/pipelines/script/DiffPane.vue'
import ScriptRevisions from '../../components/pipelines/script/ScriptRevisions.vue'
import {
  describeProblem,
  wholeProblems,
} from '../../components/pipelines/script/problems.ts'
import QueryState from '../../components/QueryState.vue'
import { scriptEditUrl } from './script-edit.url.ts'

const { t } = useMessages()
const { can } = useRoles()

const nameShape = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*$/

const template = `"""One line saying what the script computes."""
from opendatahub_flow import step


@step
def main(ctx):
    ctx.log.info("started")
`

const route = useRoute()
const router = useRouter()
const creating = computed(() => route.path.endsWith('/scripts/new'))
const typedName = ref('')
const name = computed(() =>
  creating.value ? typedName.value.trim() : String(route.params.script ?? ''),
)
const canAuthor = computed(() => can('pipeline-author'))

const detail = useScript(name, () => !creating.value)
const script = computed(() => detail.data.value?.script)
const latest = useScriptRevisionSource(name, () =>
  creating.value ? undefined : script.value?.latestRevision,
)

const editor = useScriptEditor(name)
const editorRef = ref<InstanceType<typeof CodeEditor>>()
const storeForm = ref<HTMLFormElement>()
const message = ref('')
const messageError = ref('')
const nameError = ref('')
const showChanges = ref(false)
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
    editor.load({ content: template })
  },
  { immediate: true },
)

watch(
  () => route.params.script,
  (now, before) => {
    if (before !== undefined && now !== before && !creating.value)
      started = false
  },
)

const title = computed(() =>
  creating.value
    ? t('backoffice.pipelines.titles.newScript')
    : t('backoffice.pipelines.scriptEditor.editTitle', { name: name.value }),
)
const subtitle = computed(() =>
  creating.value
    ? t('backoffice.pipelines.scriptEditor.descriptionNew')
    : (script.value?.description ??
      t('backoffice.pipelines.scriptEditor.descriptionExisting')),
)
const trail = computed(() => [
  {
    label: t('backoffice.pipelines.titles.scripts'),
    href: '/catalog/pipelines/scripts',
  },
  {
    label: creating.value
      ? t('backoffice.pipelines.titles.newScript')
      : name.value,
  },
])
const url = useUrlState(scriptEditUrl, { router })
const tab = computed({
  get: () =>
    creating.value && url.state.value.view === 'revisions'
      ? 'source'
      : url.state.value.view,
  set: (value) => url.set({ view: value }),
})
const tabs = computed<TabItem[]>(() => [
  {
    value: 'source',
    label: t('backoffice.pipelines.scriptEditor.tabs.source'),
  },
  ...(creating.value
    ? []
    : [
        {
          value: 'revisions',
          label: t('backoffice.pipelines.scriptEditor.tabs.revisions'),
        },
      ]),
])
const waiting = computed(
  () =>
    !creating.value &&
    !detail.error.value &&
    (detail.isPending.value || (latest.isPending.value && !started)),
)
const loadError = computed(
  () => detail.error.value ?? (started ? null : latest.error.value),
)
const readOnly = computed(() => !canAuthor.value)
const lineless = computed(() => wholeProblems(editor.problems.value))
const pendingActivation = computed(() => {
  const info = script.value
  if (!info || creating.value) return undefined
  return info.latestRevision !== info.activeRevision
    ? info.latestRevision
    : undefined
})

async function submit() {
  messageError.value = ''
  nameError.value = ''
  if (creating.value && !nameShape.test(name.value)) {
    nameError.value = t('backoffice.pipelines.scriptEditor.name.invalid')
    return
  }
  if (!message.value.trim()) {
    messageError.value = t(
      'backoffice.pipelines.scriptEditor.store.messageRequired',
    )
    return
  }
  const stored = await editor.save(message.value.trim(), 'python')
  if (!stored) return
  message.value = ''
  if (creating.value)
    await router.replace(
      `/catalog/pipelines/scripts/${encodeURIComponent(stored.script)}/edit`,
    )
}

function focusMessage() {
  storeForm.value?.querySelector('input')?.focus()
}

async function restore(input: { revision: number; content: string }) {
  editor.restore(input.content, input.revision)
  tab.value = 'source'
  await nextTick()
  editorRef.value?.focus()
}

async function goToProblem(problem: ValidationProblem) {
  tab.value = 'source'
  await nextTick()
  editorRef.value?.goTo(problem)
}

const activate = useActivateScript()
const dialog = ref<InstanceType<typeof ActivateDialog>>()
const target = ref(1)
const targetMessage = ref('')
const activationDone = ref(false)
const activationError = ref('')

async function askToActivate(revision: number) {
  target.value = revision
  targetMessage.value = t(
    'backoffice.pipelines.scriptEditor.activate.message',
    {
      revision,
    },
  )
  activationDone.value = false
  activationError.value = ''
  await nextTick()
  dialog.value?.open()
}

async function confirmActivation(input: { message: string }) {
  activationError.value = ''
  try {
    await activate.mutateAsync({
      name: name.value,
      revision: target.value,
      message: input.message,
    })
    activationDone.value = true
  } catch (error) {
    activationError.value = errorText(error, t)
  }
}

function leaving(event: BeforeUnloadEvent) {
  if (!editor.dirty.value) return
  event.preventDefault()
}

onMounted(() => window.addEventListener('beforeunload', leaving))
onBeforeUnmount(() => window.removeEventListener('beforeunload', leaving))
onBeforeRouteLeave(() => {
  if (!editor.dirty.value || !canAuthor.value) return true
  return window.confirm(t('backoffice.pipelines.scriptEditor.leave'))
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader :title="title" :description="subtitle">
      <template #breadcrumb>
        <Breadcrumb
          :items="trail"
          size="sm"
          :label="t('backoffice.editor.breadcrumb')"
        />
      </template>
      <template v-if="!creating" #actions>
        <Button
          :href="`/catalog/pipelines/scripts/${encodeURIComponent(name)}`"
        >
          {{ t('backoffice.pipelines.scriptEditor.viewScript') }}
        </Button>
      </template>
    </PageHeader>

    <Alert v-if="!canAuthor" data-test="read-only">
      {{
        t('backoffice.pipelines.scriptEditor.readOnly', {
          role: 'pipeline-author',
        })
      }}
    </Alert>

    <QueryState :loading="waiting" :error="loadError" @retry="detail.refetch()">
      <Alert
        v-if="editor.stale.value"
        tone="warning"
        :title="t('backoffice.pipelines.scriptEditor.stale.title')"
        data-test="stale"
      >
        <p>
          {{
            t('backoffice.pipelines.scriptEditor.stale.body', {
              revision: editor.stale.value.revision,
              author: editor.stale.value.author,
              base: editor.base.value.revision,
            })
          }}
        </p>
        <div class="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="primary"
            data-test="reapply"
            @click="editor.reapply()"
          >
            {{ t('backoffice.pipelines.scriptEditor.stale.reapply') }}
          </Button>
          <Button size="sm" data-test="take-newer" @click="editor.takeNewer()">
            {{
              t('backoffice.pipelines.scriptEditor.stale.takeNewer', {
                revision: editor.stale.value.revision,
              })
            }}
          </Button>
        </div>
      </Alert>

      <Alert
        v-if="editor.notice.value"
        :tone="editor.notice.value.tone === 'warning' ? 'warning' : 'success'"
        data-test="notice"
      >
        {{ editor.notice.value.text }}
      </Alert>

      <Alert
        v-if="editor.failure.value && !editor.stale.value"
        tone="danger"
        :title="
          editor.problems.value.length
            ? t('backoffice.pipelines.scriptEditor.failure.title')
            : undefined
        "
        data-test="failure"
      >
        <p>{{ editor.failure.value }}</p>
        <ul v-if="editor.problems.value.length" class="mt-1 list-disc pl-5">
          <li
            v-for="problem in editor.problems.value"
            :key="describeProblem(problem, t)"
          >
            <button
              v-if="problem.line !== undefined"
              type="button"
              class="text-left underline"
              @click="goToProblem(problem)"
            >
              {{ describeProblem(problem, t) }}
            </button>
            <template v-else>{{ describeProblem(problem, t) }}</template>
          </li>
        </ul>
        <p
          v-if="editor.problems.value.length && lineless.length === 0"
          class="mt-1"
        >
          {{ t('backoffice.pipelines.scriptEditor.failure.marked') }}
        </p>
      </Alert>

      <TextField
        v-if="creating"
        v-model="typedName"
        :label="t('backoffice.pipelines.scriptEditor.name.label')"
        mono
        required
        :readonly="!canAuthor"
        :error="nameError"
        :hint="t('backoffice.pipelines.scriptEditor.name.hint')"
      />

      <Tabs
        v-model="tab"
        :tabs="tabs"
        :label="t('backoffice.pipelines.scriptEditor.tabs.label')"
      >
        <template #source>
          <div class="flex flex-col gap-6">
            <section class="flex flex-col gap-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-3">
                  <span class="text-body-sm text-ink-muted" data-test="base">
                    <template v-if="editor.base.value.revision !== undefined">
                      {{
                        t(
                          'backoffice.pipelines.scriptEditor.source.fromRevision',
                          {
                            revision: editor.base.value.revision,
                          },
                        )
                      }}
                    </template>
                    <template v-else>
                      {{
                        t('backoffice.pipelines.scriptEditor.source.notStored')
                      }}
                    </template>
                  </span>
                  <Tag
                    v-if="editor.dirty.value"
                    tone="warning"
                    data-test="dirty"
                  >
                    {{ t('backoffice.pipelines.scriptEditor.source.unsaved') }}
                  </Tag>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <Button size="sm" @click="editorRef?.find()">
                    {{ t('backoffice.pipelines.scriptEditor.source.find') }}
                  </Button>
                  <Button
                    size="sm"
                    :aria-expanded="showChanges"
                    aria-controls="changes"
                    :disabled="!editor.dirty.value"
                    @click="showChanges = !showChanges"
                  >
                    {{
                      showChanges
                        ? t(
                            'backoffice.pipelines.scriptEditor.source.hideChanges',
                          )
                        : t(
                            'backoffice.pipelines.scriptEditor.source.showChanges',
                          )
                    }}
                  </Button>
                  <Button
                    v-if="canAuthor"
                    size="sm"
                    :disabled="!editor.dirty.value"
                    @click="editor.discard()"
                  >
                    {{ t('backoffice.pipelines.scriptEditor.source.discard') }}
                  </Button>
                </div>
              </div>
              <CodeEditor
                ref="editorRef"
                v-model="editor.text.value"
                :label="
                  name
                    ? t('backoffice.pipelines.scriptEditor.source.label', {
                        name,
                      })
                    : t('backoffice.pipelines.scriptEditor.source.labelNew')
                "
                :read-only="readOnly"
                :problems="editor.problems.value"
                @save="focusMessage"
              />
              <p class="text-body-sm text-ink-muted">
                {{ t('backoffice.pipelines.scriptEditor.source.helpFind') }}
                <template v-if="canAuthor">
                  {{ t('backoffice.pipelines.scriptEditor.source.helpSave') }}
                </template>
                {{ t('backoffice.pipelines.scriptEditor.source.helpLeave') }}
              </p>
              <Panel
                v-if="showChanges && editor.dirty.value"
                id="changes"
                :title="
                  t('backoffice.pipelines.scriptEditor.source.changesHeading')
                "
                :heading-level="3"
              >
                <DiffPane
                  :original="editor.base.value.content"
                  :modified="editor.text.value"
                  :original-label="
                    editor.base.value.revision !== undefined
                      ? t('backoffice.pipelines.scriptEditor.source.revision', {
                          revision: editor.base.value.revision,
                        })
                      : t('backoffice.pipelines.scriptEditor.source.template')
                  "
                  :modified-label="
                    t('backoffice.pipelines.scriptEditor.source.yourEdit')
                  "
                />
              </Panel>
            </section>

            <form
              v-if="canAuthor"
              ref="storeForm"
              :aria-label="t('backoffice.pipelines.scriptEditor.store.label')"
              novalidate
              @submit.prevent="submit"
            >
              <p
                v-if="pendingActivation !== undefined && !editor.dirty.value"
                class="text-body-sm text-ink-muted pb-3"
              >
                {{
                  t('backoffice.pipelines.scriptEditor.store.pending', {
                    revision: pendingActivation,
                    active:
                      script?.activeRevision ??
                      t('backoffice.pipelines.scriptEditor.store.noneActive'),
                  })
                }}
              </p>
              <ActionBar>
                <TextField
                  v-model="message"
                  :label="t('backoffice.pipelines.scriptEditor.store.message')"
                  required
                  :error="messageError"
                  :hint="
                    t('backoffice.pipelines.scriptEditor.store.messageHint')
                  "
                />
                <template #actions>
                  <Button
                    v-if="
                      pendingActivation !== undefined && !editor.dirty.value
                    "
                    data-test="activate-latest"
                    @click="askToActivate(pendingActivation)"
                  >
                    {{
                      t('backoffice.pipelines.scriptEditor.store.activate', {
                        revision: pendingActivation,
                      })
                    }}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    :loading="editor.saving.value"
                    :disabled="!editor.dirty.value && !creating"
                  >
                    {{
                      editor.saving.value
                        ? t('backoffice.pipelines.scriptEditor.store.storing')
                        : t('backoffice.pipelines.scriptEditor.store.submit')
                    }}
                  </Button>
                </template>
              </ActionBar>
            </form>
          </div>
        </template>

        <template #revisions>
          <ScriptRevisions
            :name="name"
            :can-author="canAuthor"
            @restore="restore"
            @activate="askToActivate"
          />
        </template>
      </Tabs>

      <ActivateDialog
        v-if="script"
        ref="dialog"
        :script="name"
        :revision="target"
        :active-revision="script.activeRevision"
        :initial-message="targetMessage"
        :pending="activate.isPending.value"
        :error="activationError"
        :done="activationDone"
        @confirm="confirmActivation"
      />
    </QueryState>
  </div>
</template>
