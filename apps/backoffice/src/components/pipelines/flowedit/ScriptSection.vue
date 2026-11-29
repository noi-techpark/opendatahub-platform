<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { errorText } from '../../../api/error-text.ts'
import { isNotFound } from '../../../api/result.ts'
import {
  useSaveScriptRevision,
  useScript,
  useScripts,
  useScriptRevisionSource,
} from '../../../composables/use-engine.ts'
import { useScriptEditor } from '../../../composables/use-script-editor.ts'
import { Alert, Button, Modal, Tag } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import TextField from '../../form/TextField.vue'
import ConfirmDialog from '../bindings/ConfirmDialog.vue'
import CodeEditor from '../script/CodeEditor.vue'
import { describeProblem } from '../script/problems.ts'
import { scriptNameProblem, starterScript } from '../script/starter.ts'
import { scriptName } from '../canvas/model.ts'

const props = withDefaults(
  defineProps<{
    uses: string
    readOnly: boolean
    // The editor takes the height its parent has left.
    fill?: boolean
    // The flow and step that run the script: other flows sharing it make it read-only first.
    flowName?: string
    stepId?: string
  }>(),
  { fill: false, flowName: '', stepId: '' },
)
const emit = defineEmits<{
  // The step now runs this script, a copy made for it.
  rewire: [name: string]
}>()

const { t } = useMessages()
const name = computed(() => scriptName(props.uses))
const detail = useScript(name)
const script = computed(() => detail.data.value?.script)
const latest = useScriptRevisionSource(name, () => script.value?.latestRevision)
const editor = useScriptEditor(name)
const code = ref<InstanceType<typeof CodeEditor>>()
const message = ref('')
const messageError = ref('')
const started = ref(false)
const scriptList = useScripts()
const saveCopy = useSaveScriptRevision()
const unlocked = ref(false)
const confirmDialog = ref<InstanceType<typeof ConfirmDialog>>()
const copyOpen = ref(false)
const copyForm = useId()
const copyName = ref('')
const copyError = ref('')

watch(
  () => latest.data.value,
  (revision) => {
    if (started.value || !revision) return
    started.value = true
    editor.load(revision)
  },
  { immediate: true },
)

const missing = computed(
  () => detail.error.value !== null && isNotFound(detail.error.value),
)
// Other flows that run the script: a new revision changes their runs once it is activated.
const sharedWith = computed(() =>
  (script.value?.usedBy ?? []).filter((flow) => flow !== props.flowName),
)
const shared = computed(() => sharedWith.value.length > 0)
const locked = computed(
  () => props.readOnly || (shared.value && !unlocked.value),
)
const creating = computed(() => missing.value && !props.readOnly)
const taken = computed(() =>
  (scriptList.data.value ?? []).map((item) => item.name),
)

watch(
  missing,
  (gone) => {
    if (!gone || started.value || props.readOnly) return
    started.value = true
    editor.load({ content: starterScript(name.value) })
    message.value = t('backoffice.pipelines.flowEditor.script.firstVersion', {
      flow: props.flowName || t('backoffice.pipelines.flowEditor.script.aFlow'),
    })
  },
  { immediate: true },
)

watch(name, () => {
  unlocked.value = false
})

function openCopy() {
  copyName.value = `${props.flowName}.${props.stepId}`
  copyError.value = ''
  copyOpen.value = true
}

function closeCopy() {
  copyOpen.value = false
}

// The copy starts from the code in the editor, edits included, and runs at once: no other flow
// uses it.
async function makeCopy() {
  const wanted = copyName.value.trim()
  copyError.value = scriptNameProblem(wanted, taken.value, t)
  if (copyError.value) return
  try {
    await saveCopy.mutateAsync({
      name: wanted,
      body: {
        language: 'python',
        content: editor.text.value,
        message: t('backoffice.pipelines.flowEditor.script.copyMessage', {
          name: name.value,
          flow: props.flowName,
        }),
        activate: true,
      },
    })
  } catch (error) {
    copyError.value = errorText(error, t)
    return
  }
  closeCopy()
  emit('rewire', wanted)
}

const pending = computed(() => {
  const info = script.value
  return info && info.latestRevision !== info.activeRevision
    ? info.latestRevision
    : undefined
})

async function save() {
  messageError.value = ''
  if (!message.value.trim()) {
    messageError.value = t('backoffice.pipelines.flowEditor.messageRequired')
    return
  }
  const stored = await editor.save(
    message.value.trim(),
    'python',
    creating.value || editor.base.value.revision === undefined,
  )
  if (stored) message.value = ''
}
</script>

<template>
  <section
    class="flex flex-col gap-3"
    :class="fill ? 'min-h-0 flex-1' : ''"
    aria-labelledby="script-source-heading"
    data-section="script"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 id="script-source-heading" class="text-title-sm">
        {{ t('backoffice.pipelines.titles.script') }}
        <span class="font-mono">{{ name }}</span>
      </h3>
      <div class="text-body flex flex-wrap items-center gap-2">
        <span
          v-if="editor.base.value.revision !== undefined"
          class="text-ink-muted"
        >
          {{
            t('backoffice.pipelines.flowEditor.base.from', {
              revision: editor.base.value.revision,
            })
          }}
        </span>
        <Tag
          v-if="editor.dirty.value"
          tone="warning"
          data-testid="script-dirty"
        >
          {{ t('backoffice.pipelines.flowEditor.script.dirty') }}
        </Tag>
        <RouterLink
          :to="`/catalog/pipelines/scripts/${encodeURIComponent(name)}/edit`"
        >
          {{ t('backoffice.pipelines.flowEditor.script.openPage') }}
        </RouterLink>
      </div>
    </div>
    <Alert
      v-if="missing && readOnly"
      tone="warning"
      data-testid="script-missing"
    >
      {{ t('backoffice.pipelines.flowEditor.script.missing', { name }) }}
    </Alert>
    <p
      v-else-if="detail.isPending.value"
      class="text-ink-muted text-body"
      role="status"
    >
      {{ t('backoffice.pipelines.flowEditor.script.loading') }}
    </p>
    <div
      v-else-if="started"
      class="flex flex-col gap-3"
      :class="fill ? 'min-h-0 flex-1' : ''"
    >
      <Alert
        v-if="creating"
        :title="t('backoffice.pipelines.flowEditor.script.newTitle')"
        data-testid="script-new"
      >
        {{ t('backoffice.pipelines.flowEditor.script.newBody', { name }) }}
      </Alert>
      <Alert
        v-if="shared && !unlocked && !readOnly"
        tone="warning"
        data-testid="script-shared"
      >
        <p>
          {{
            t('backoffice.pipelines.flowEditor.script.shared', {
              name,
              flows: [flowName, ...sharedWith].join(', '),
            })
          }}
        </p>
        <div class="mt-2 flex flex-wrap gap-2">
          <Button
            size="sm"
            data-testid="edit-shared"
            @click="confirmDialog?.open()"
          >
            {{ t('backoffice.pipelines.flowEditor.script.editShared') }}
          </Button>
          <Button
            variant="primary"
            size="sm"
            data-testid="make-copy"
            @click="openCopy"
          >
            {{ t('backoffice.pipelines.flowEditor.script.makeCopy') }}
          </Button>
        </div>
      </Alert>
      <Alert
        v-if="editor.notice.value"
        :tone="editor.notice.value.tone === 'warning' ? 'warning' : 'success'"
        data-testid="script-notice"
      >
        {{ editor.notice.value.text }}
      </Alert>
      <Alert
        v-if="editor.stale.value"
        tone="warning"
        :title="t('backoffice.pipelines.flowEditor.script.staleTitle')"
        data-testid="script-stale"
      >
        <p>
          {{
            t('backoffice.pipelines.flowEditor.script.staleBody', {
              newer: editor.stale.value.revision,
              base: editor.base.value.revision ?? '',
            })
          }}
        </p>
        <div class="mt-2 flex flex-wrap gap-2">
          <Button variant="primary" size="sm" @click="editor.reapply()">
            {{ t('backoffice.pipelines.flowEditor.stale.reapply') }}
          </Button>
          <Button size="sm" @click="editor.takeNewer()">
            {{
              t('backoffice.pipelines.flowEditor.stale.takeNewer', {
                revision: editor.stale.value.revision,
              })
            }}
          </Button>
        </div>
      </Alert>
      <Alert
        v-if="editor.failure.value && !editor.stale.value"
        tone="danger"
        :title="
          editor.problems.value.length
            ? t('backoffice.pipelines.flowEditor.script.notStored')
            : undefined
        "
        data-testid="script-failure"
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
              @click="code?.goTo(problem)"
            >
              {{ describeProblem(problem, t) }}
            </button>
            <template v-else>{{ describeProblem(problem, t) }}</template>
          </li>
        </ul>
      </Alert>
      <CodeEditor
        ref="code"
        v-model="editor.text.value"
        :class="
          fill
            ? 'min-h-0 flex-1 [&_.cm-editor]:h-full [&_.cm-editor]:min-h-0'
            : ''
        "
        :label="t('backoffice.pipelines.flowEditor.script.label', { name })"
        :read-only="locked"
        :problems="editor.problems.value"
        @save="save"
      />
      <p class="text-ink-muted text-body-sm">
        {{ t('backoffice.pipelines.flowEditor.script.hint') }}
      </p>
      <form
        v-if="!locked"
        class="flex flex-col gap-2"
        :aria-label="t('backoffice.pipelines.flowEditor.script.saveForm')"
        novalidate
        @submit.prevent="save"
      >
        <TextField
          v-model="message"
          :label="t('backoffice.pipelines.flowEditor.script.message')"
          required
          :error="messageError"
          :hint="t('backoffice.pipelines.flowEditor.script.messageHint')"
        />
        <div class="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            :disabled="
              editor.saving.value || (!editor.dirty.value && !creating)
            "
            :loading="editor.saving.value"
          >
            {{
              editor.saving.value
                ? t('backoffice.editor.saving')
                : t('backoffice.pipelines.flowEditor.script.save')
            }}
          </Button>
          <Button v-if="editor.dirty.value" size="sm" @click="editor.discard()">
            {{ t('backoffice.pipelines.flowEditor.script.discard') }}
          </Button>
        </div>
        <p
          v-if="pending !== undefined && !editor.dirty.value"
          class="text-ink-muted text-body-sm"
        >
          {{
            t('backoffice.pipelines.flowEditor.script.pending', {
              pending,
              active:
                script?.activeRevision ??
                t('backoffice.pipelines.flowEditor.script.noActive'),
            })
          }}
        </p>
      </form>
    </div>
    <Alert v-else-if="detail.error.value" tone="danger">
      {{ errorText(detail.error.value, t) }}
    </Alert>
    <ConfirmDialog
      ref="confirmDialog"
      :title="t('backoffice.pipelines.flowEditor.script.confirmTitle')"
      :description="
        t('backoffice.pipelines.flowEditor.script.confirmBody', {
          name,
          flows: sharedWith.join(', '),
        })
      "
      :confirm-label="t('backoffice.pipelines.flowEditor.script.confirm')"
      variant="primary"
      @confirm="
        () => {
          unlocked = true
          confirmDialog?.close()
        }
      "
    />
    <Modal
      v-model:open="copyOpen"
      size="sm"
      :title="
        t('backoffice.pipelines.flowEditor.script.copyTitle', {
          flow: flowName,
        })
      "
      :close-label="t('common.close')"
    >
      <form
        :id="copyForm"
        class="flex flex-col gap-4"
        data-testid="copy-dialog"
        novalidate
        @submit.prevent="makeCopy"
      >
        <p class="text-ink-muted">
          {{
            t('backoffice.pipelines.flowEditor.script.copyBody', {
              step: stepId,
              name,
            })
          }}
        </p>
        <TextField
          v-model="copyName"
          :label="t('backoffice.pipelines.flowEditor.script.copyName')"
          mono
          required
          :error="copyError"
          :hint="t('backoffice.pipelines.flowEditor.script.copyHint')"
        />
      </form>
      <template #footer>
        <Button @click="closeCopy">{{ t('common.cancel') }}</Button>
        <Button
          type="submit"
          variant="primary"
          :form="copyForm"
          :disabled="saveCopy.isPending.value"
          :loading="saveCopy.isPending.value"
        >
          {{
            saveCopy.isPending.value
              ? t('backoffice.pipelines.flowEditor.script.creating')
              : t('backoffice.pipelines.flowEditor.script.copyCreate')
          }}
        </Button>
      </template>
    </Modal>
  </section>
</template>
