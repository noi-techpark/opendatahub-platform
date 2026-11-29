<script setup lang="ts">
import { Button, Checkbox, TextInput } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, onMounted, ref, useId } from 'vue'
import NodeIcon from './NodeIcon.vue'
import { TRIGGER_ID } from './model.ts'
import {
  PICKER_DRAG_TYPE,
  filterEntries,
  groupEntries,
  type PaletteEntry,
} from './palette.ts'

const props = defineProps<{
  entries: PaletteEntry[]
  // The step the new one goes after; empty for a step that waits for nothing.
  after?: string
}>()
const emit = defineEmits<{
  add: [entry: PaletteEntry, finallyStep: boolean]
  newScript: [finallyStep: boolean]
  close: []
}>()

const { t } = useMessages()
const query = ref('')
const finallyStep = ref(false)
const id = useId()
const root = ref<HTMLElement>()
const list = ref<HTMLElement>()
const shown = computed(() => filterEntries(props.entries, query.value))
const groups = computed(() => groupEntries(shown.value))
const where = computed(() => {
  if (props.after === TRIGGER_ID) {
    return t('backoffice.pipelines.canvas.panel.nextToTrigger')
  }
  return props.after
    ? t('backoffice.pipelines.canvas.panel.after', { step: props.after })
    : t('backoffice.pipelines.canvas.panel.nothing')
})

const categoryKeys: Record<string, MessageKey> = {
  fetch: 'backoffice.pipelines.canvas.panel.category.fetch',
  read: 'backoffice.pipelines.canvas.panel.category.read',
  query: 'backoffice.pipelines.canvas.panel.category.query',
  script: 'backoffice.pipelines.canvas.panel.category.script',
  layers: 'backoffice.pipelines.canvas.panel.category.layers',
  write: 'backoffice.pipelines.canvas.panel.category.write',
}

function categoryName(category: string) {
  const key = categoryKeys[category]
  return key ? t(key) : category
}

function searchInput() {
  return root.value?.querySelector<HTMLInputElement>('input[type=search]')
}

onMounted(() => searchInput()?.focus())

function options(): HTMLElement[] {
  return [...(list.value?.querySelectorAll<HTMLElement>('button') ?? [])]
}

function move(from: HTMLElement | null, step: number) {
  const items = options()
  if (items.length === 0) {
    return
  }
  const at = from ? items.indexOf(from) : -1
  const next = Math.min(items.length - 1, Math.max(0, at + step))
  items[next]?.focus()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    emit('close')
    return
  }
  const target = event.target as HTMLElement
  const inList = list.value?.contains(target) ?? false
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    move(inList ? target : null, 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (inList && options()[0] === target) {
      searchInput()?.focus()
    } else {
      move(inList ? target : null, -1)
    }
  } else if (event.key === 'Enter' && target === searchInput()) {
    const first = shown.value[0]
    if (first) {
      event.preventDefault()
      emit('add', first, finallyStep.value)
    }
  }
}

function dragStart(event: DragEvent, entry: PaletteEntry) {
  event.dataTransfer?.setData(
    PICKER_DRAG_TYPE,
    JSON.stringify({ key: entry.key, finallyStep: finallyStep.value }),
  )
  event.dataTransfer?.setData('text/plain', entry.title)
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copy'
  }
}

defineExpose({ focus: () => nextTick(() => searchInput()?.focus()) })
</script>

<template>
  <section
    ref="root"
    role="dialog"
    :aria-labelledby="`${id}-heading`"
    class="border-line bg-surface flex h-full w-full flex-col gap-3 border-l p-4 shadow-[0_6px_16px_rgb(var(--color-ink)/0.12)]"
    data-testid="nodes-panel"
    @keydown="onKeydown"
  >
    <div class="flex items-center justify-between gap-2">
      <h3 :id="`${id}-heading`" class="text-title-sm">
        {{ t('backoffice.pipelines.canvas.panel.title') }}
      </h3>
      <Button
        variant="ghost"
        size="sm"
        data-testid="close-nodes-panel"
        @click="emit('close')"
      >
        {{ t('common.close') }}
        <span class="sr-only">
          {{ t('backoffice.pipelines.canvas.panel.closeSuffix') }}
        </span>
      </Button>
    </div>
    <TextInput
      v-model="query"
      type="search"
      autocomplete="off"
      :label="t('backoffice.pipelines.canvas.panel.find')"
      hide-label
      :placeholder="t('backoffice.pipelines.canvas.panel.placeholder')"
    />
    <Checkbox
      v-model="finallyStep"
      :label="t('backoffice.pipelines.canvas.panel.finally')"
      data-testid="palette-finally"
    />
    <Button
      class="justify-start"
      data-testid="new-script"
      @click="emit('newScript', finallyStep)"
    >
      <template #leading>
        <NodeIcon area="script" :size="16" />
      </template>
      {{ t('backoffice.pipelines.canvas.panel.newScript') }}
    </Button>
    <p class="text-ink-muted text-caption">
      {{ t('backoffice.pipelines.canvas.panel.where', { where }) }}
    </p>
    <p v-if="!shown.length" class="text-ink-muted text-body" role="status">
      {{ t('backoffice.pipelines.canvas.panel.noMatch') }}
    </p>
    <div ref="list" class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      <section
        v-for="(group, at) in groups"
        :key="group.category"
        :aria-labelledby="`${id}-group-${at}`"
        class="flex flex-col gap-1"
        :data-category="group.category"
      >
        <h4 :id="`${id}-group-${at}`" class="text-ink text-body font-bold">
          {{ categoryName(group.category) }}
        </h4>
        <ul class="m-0 flex list-none flex-col gap-1 p-0">
          <li v-for="entry in group.entries" :key="entry.key">
            <button
              type="button"
              draggable="true"
              class="picker-entry border-line bg-surface hover:border-accent hover:bg-surface-muted focus-visible:border-accent rounded-control flex w-full items-center gap-3 border p-2 text-left"
              :data-entry="entry.key"
              @click="emit('add', entry, finallyStep)"
              @dragstart="dragStart($event, entry)"
            >
              <NodeIcon :area="entry.area" :size="16" />
              <span class="flex min-w-0 flex-col gap-0.5">
                <span class="text-ui break-words font-bold">
                  {{ entry.title }}
                </span>
                <span v-if="entry.description" class="text-ink-muted text-body">
                  {{ entry.description }}
                </span>
                <span
                  v-if="entry.suggestsFinally"
                  class="text-ink-muted text-caption"
                >
                  {{ t('backoffice.pipelines.canvas.panel.usuallyLast') }}
                </span>
              </span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>
