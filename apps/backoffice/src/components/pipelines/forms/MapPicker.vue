<script setup lang="ts">
import { IconButton } from 'opendatahub-vue-design'
import { Link } from '@lucide/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue'
import SocketGlyph from '../canvas/SocketGlyph.vue'
import { groupCandidates, type RefCandidate } from './references.ts'
import { chipText } from './reference-words.ts'

const props = defineProps<{
  // What the input is called, for the name of the button.
  label: string
  // The values that fit the input: outputs of earlier steps and fields of the flow.
  candidates: RefCandidate[]
}>()
const emit = defineEmits<{ pick: [path: string] }>()

const open = ref(false)
const id = useId()
const root = ref<HTMLElement>()
const button = ref<InstanceType<typeof IconButton>>()
const { t } = useMessages()
const groups = computed(() => groupCandidates(props.candidates, t))

async function toggle() {
  open.value = !open.value
  if (open.value) {
    await nextTick()
    root.value?.querySelector<HTMLElement>('[data-candidate]')?.focus()
    document.addEventListener('pointerdown', outside)
  } else {
    document.removeEventListener('pointerdown', outside)
  }
}

function close(refocus: boolean) {
  open.value = false
  document.removeEventListener('pointerdown', outside)
  if (refocus) (button.value?.$el as HTMLElement | undefined)?.focus()
}

function outside(event: Event) {
  if (!root.value?.contains(event.target as Node)) {
    close(false)
  }
}

function choose(path: string) {
  close(true)
  emit('pick', path)
}

function move(step: number) {
  const items = [
    ...(root.value?.querySelectorAll<HTMLElement>('[data-candidate]') ?? []),
  ]
  const at = items.indexOf(document.activeElement as HTMLElement)
  items[Math.min(items.length - 1, Math.max(0, at + step))]?.focus()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    close(true)
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    move(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
  }
}

onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))
</script>

<template>
  <span ref="root" class="relative inline-flex" @keydown="onKeydown">
    <IconButton
      ref="button"
      :label="t('backoffice.pipelines.forms.picker.use', { label })"
      size="md"
      class="border-line-strong border"
      :aria-expanded="open"
      :aria-controls="open ? id : undefined"
      aria-haspopup="true"
      data-testid="map-picker"
      @click="toggle"
    >
      <Link class="size-4" aria-hidden="true" />
    </IconButton>
    <span
      v-if="open"
      :id="id"
      role="group"
      :aria-label="t('backoffice.pipelines.forms.picker.fit', { label })"
      class="border-line bg-surface rounded-control absolute right-0 top-full z-30 mt-1 flex max-h-80 w-80 max-w-[80vw] flex-col gap-2 overflow-y-auto border p-2 shadow-lg"
      data-testid="map-picker-list"
    >
      <span v-if="!groups.length" class="text-ink-muted text-body-sm px-2 py-1">
        {{ t('backoffice.pipelines.forms.picker.none') }}
      </span>
      <span
        v-for="group in groups"
        :key="group.group"
        class="flex flex-col gap-0.5"
      >
        <span class="text-ink-muted text-caption px-2 font-bold">{{
          group.label
        }}</span>
        <button
          v-for="item in group.items"
          :key="item.path"
          type="button"
          data-candidate
          :data-path="item.path"
          class="hover:bg-surface-muted focus-visible:bg-surface-muted rounded-control text-body-sm flex items-center gap-2 px-2 py-1 text-left"
          @click="choose(item.path)"
        >
          <SocketGlyph
            :type="item.type === 'any' ? undefined : item.type"
            :size="12"
          />
          <span class="min-w-0 flex-1 truncate">{{
            chipText(item.path, t)
          }}</span>
          <span
            v-if="item.type !== 'any'"
            class="text-ink-muted text-caption"
            >{{ item.type }}</span
          >
        </button>
      </span>
    </span>
  </span>
</template>
