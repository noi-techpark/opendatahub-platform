<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Binding, FlowTarget } from '../../../composables/engine-types.ts'
import { useBindings } from '../../../composables/use-engine.ts'
import { Alert, Button, Tag } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import QueryState from '../../QueryState.vue'
import BindingEditor from '../bindings/BindingEditor.vue'
import { bindingTags, matchText } from '../bindings/binding-text.ts'
import { afterRunFlows, bindingLine } from '../canvas/trigger.ts'

const props = defineProps<{
  flow: string
  target: FlowTarget
  definition: Record<string, unknown> | null
  canAuthor: boolean
}>()

const { t } = useMessages()
const bindings = useBindings(() => ({ flow: props.flow }))
const list = computed(() => bindings.data.value ?? [])
const after = computed(() => afterRunFlows(props.definition))
const editing = ref<Binding | 'new' | null>(null)
const notice = ref('')

function edit(binding: Binding) {
  notice.value = ''
  editing.value = binding
}

function add() {
  notice.value = ''
  editing.value = 'new'
}

function saved(binding: Binding) {
  notice.value = t('backoffice.pipelines.flowEditor.trigger.saved', {
    target: matchText(t, binding),
  })
  editing.value = null
}

function deleted() {
  notice.value = t('backoffice.pipelines.flowEditor.trigger.deleted')
  editing.value = null
}
</script>

<template>
  <div class="flex flex-col gap-4" data-testid="trigger-panel">
    <Alert
      :title="t('backoffice.pipelines.flowEditor.trigger.noteTitle')"
      data-testid="trigger-note"
    >
      {{ t('backoffice.pipelines.flowEditor.trigger.note') }}
    </Alert>
    <Alert v-if="notice" tone="success" data-testid="trigger-notice">
      {{ notice }}
    </Alert>
    <template v-if="editing">
      <h3 class="text-title-sm">
        {{
          editing === 'new'
            ? t('backoffice.pipelines.titles.newBinding')
            : matchText(t, editing)
        }}
      </h3>
      <BindingEditor
        :flow="flow"
        :target="target"
        :binding="editing === 'new' ? undefined : editing"
        :can-author="canAuthor"
        @saved="saved"
        @deleted="deleted"
        @cancel="editing = null"
      />
    </template>
    <template v-else>
      <section class="flex flex-col gap-2" aria-labelledby="bindings-heading">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 id="bindings-heading" class="text-title-sm">
            {{
              t('backoffice.pipelines.flowEditor.trigger.bindingsOf', { flow })
            }}
          </h3>
          <Button
            v-if="canAuthor"
            size="sm"
            data-testid="add-binding"
            @click="add"
          >
            {{ t('backoffice.pipelines.flowEditor.trigger.add') }}
          </Button>
        </div>
        <QueryState
          :loading="bindings.isPending.value"
          :error="bindings.error.value"
          @retry="bindings.refetch()"
        >
          <p v-if="!list.length" class="text-ink-muted text-body">
            {{ t('backoffice.pipelines.flowEditor.trigger.none') }}
          </p>
          <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
            <li
              v-for="binding in list"
              :key="binding.id"
              class="border-line rounded-control text-body flex flex-col gap-1 border p-3"
              :data-binding="binding.id"
            >
              <span class="font-bold">{{ bindingLine(t, binding) }}</span>
              <span class="flex flex-wrap gap-1">
                <Tag
                  v-for="tag in bindingTags(t, binding)"
                  :key="tag.label"
                  :tone="tag.tone"
                >
                  {{ tag.label }}
                </Tag>
              </span>
              <div>
                <Button
                  size="xs"
                  :aria-label="
                    t(
                      canAuthor
                        ? 'backoffice.pipelines.flowEditor.trigger.editAria'
                        : 'backoffice.pipelines.flowEditor.trigger.viewAria',
                      { target: matchText(t, binding) },
                    )
                  "
                  @click="edit(binding)"
                >
                  {{
                    t(
                      canAuthor
                        ? 'backoffice.pipelines.flowEditor.trigger.edit'
                        : 'backoffice.pipelines.flowEditor.trigger.view',
                    )
                  }}
                </Button>
              </div>
            </li>
          </ul>
        </QueryState>
      </section>
      <section class="flex flex-col gap-2" aria-labelledby="after-heading">
        <h3 id="after-heading" class="text-title-sm">
          {{ t('backoffice.pipelines.flowEditor.trigger.afterHeading') }}
        </h3>
        <p v-if="!after.length" class="text-ink-muted text-body">
          {{ t('backoffice.pipelines.flowEditor.trigger.afterNone') }}
        </p>
        <p v-else class="text-body">
          {{
            t('backoffice.pipelines.flowEditor.trigger.afterBody', {
              flows: after.join(', '),
              key: 'on.afterRun',
            })
          }}
        </p>
      </section>
    </template>
  </div>
</template>
