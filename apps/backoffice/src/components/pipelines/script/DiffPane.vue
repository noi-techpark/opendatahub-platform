<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { python } from '@codemirror/lang-python'
import { useMessages } from '@opendatahub/i18n/vue'
import { MergeView, unifiedMergeView } from '@codemirror/merge'
import { EditorState, type Extension } from '@codemirror/state'
import { EditorView, lineNumbers } from '@codemirror/view'
import { phrasesIn } from './phrases.ts'
import { editorTheme, highlighting } from './theme.ts'

const props = defineProps<{
  original: string
  modified: string
  originalLabel: string
  modifiedLabel: string
}>()

const { t } = useMessages()

// Below this width two editors side by side no longer fit, and one unified view takes over.
const narrowQuery = '(max-width: 767.98px)'

const host = ref<HTMLDivElement>()
const narrow = ref(false)
let side: MergeView | undefined
let unified: EditorView | undefined
let media: MediaQueryList | undefined

const labelled = (label: string): Extension =>
  EditorView.contentAttributes.of({
    'aria-label': label,
    'aria-readonly': 'true',
  })

const shared = (label: string): Extension[] => [
  lineNumbers(),
  python(),
  editorTheme,
  highlighting,
  EditorView.lineWrapping,
  EditorState.readOnly.of(true),
  phrasesIn(t),
  labelled(label),
]

function destroy() {
  side?.destroy()
  unified?.destroy()
  side = undefined
  unified = undefined
}

function build() {
  destroy()
  if (!host.value) return
  if (narrow.value) {
    unified = new EditorView({
      parent: host.value,
      doc: props.modified,
      extensions: [
        ...shared(
          t('backoffice.pipelines.scriptCode.diff.unifiedLabel', {
            modified: props.modifiedLabel,
            original: props.originalLabel,
          }),
        ),
        unifiedMergeView({
          original: props.original,
          mergeControls: false,
          highlightChanges: true,
          gutter: true,
        }),
      ],
    })
    return
  }
  side = new MergeView({
    parent: host.value,
    a: { doc: props.original, extensions: shared(props.originalLabel) },
    b: { doc: props.modified, extensions: shared(props.modifiedLabel) },
    highlightChanges: true,
    gutter: true,
  })
}

function follow(event: MediaQueryListEvent) {
  narrow.value = event.matches
}

onMounted(() => {
  media = window.matchMedia?.(narrowQuery)
  narrow.value = media?.matches ?? false
  media?.addEventListener('change', follow)
  build()
})

onBeforeUnmount(() => {
  media?.removeEventListener('change', follow)
  destroy()
})

watch([narrow, () => props.original, () => props.modified], build)
</script>

<template>
  <div class="flex flex-col gap-2">
    <div
      v-if="!narrow"
      class="text-body-sm grid grid-cols-2 gap-2 font-bold"
      aria-hidden="true"
    >
      <span>{{ originalLabel }}</span>
      <span>{{ modifiedLabel }}</span>
    </div>
    <p v-else class="text-body-sm text-ink-muted">
      {{
        t('backoffice.pipelines.scriptCode.diff.unified', {
          modified: modifiedLabel,
          original: originalLabel,
        })
      }}
    </p>
    <div
      ref="host"
      data-test="diff-pane"
      :data-layout="narrow ? 'unified' : 'side'"
    ></div>
  </div>
</template>
