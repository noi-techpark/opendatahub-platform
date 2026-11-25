<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete'
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentLess,
  indentMore,
} from '@codemirror/commands'
import {
  bracketMatching,
  indentOnInput,
  indentUnit,
} from '@codemirror/language'
import { lintGutter, lintKeymap, setDiagnostics } from '@codemirror/lint'
import {
  highlightSelectionMatches,
  openSearchPanel,
  search,
  searchKeymap,
} from '@codemirror/search'
import { Compartment, EditorState } from '@codemirror/state'
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view'
import { python, pythonLanguage } from '@codemirror/lang-python'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import type { ValidationProblem } from '../../../composables/engine-types.ts'
import { diagnosticsFor, positionOf } from './problems.ts'
import { phrasesIn } from './phrases.ts'
import { sdkCompletionSource } from './sdk.ts'
import { editorTheme, highlighting, scrollerFocus } from './theme.ts'

const props = withDefaults(
  defineProps<{
    modelValue: string
    label: string
    readOnly?: boolean
    problems?: ValidationProblem[]
  }>(),
  { readOnly: false, problems: () => [] },
)
const emit = defineEmits<{ 'update:modelValue': [value: string]; save: [] }>()

const { t } = useMessages()
const { current } = useLocale()

const host = ref<HTMLDivElement>()
let view: EditorView | undefined
let lastEmitted = props.modelValue

const access = new Compartment()
const labelling = new Compartment()
const phrases = new Compartment()

// Escape then Tab leaves the editor, so the Tab key does not trap keyboard users.
let released = false

function tab(command: (view: EditorView) => boolean) {
  return (target: EditorView) => {
    if (released) {
      released = false
      return false
    }
    return command(target)
  }
}

const accessExtension = () => [
  EditorState.readOnly.of(props.readOnly),
  EditorView.contentAttributes.of({
    'aria-readonly': String(props.readOnly),
  }),
]

const labelExtension = () =>
  EditorView.contentAttributes.of({ 'aria-label': props.label })

function applyProblems() {
  if (!view) return
  view.dispatch(
    setDiagnostics(view.state, diagnosticsFor(view.state.doc, props.problems)),
  )
}

onMounted(() => {
  view = new EditorView({
    parent: host.value,
    state: EditorState.create({
      doc: props.modelValue,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        highlightSelectionMatches(),
        indentUnit.of('    '),
        python(),
        pythonLanguage.data.of({ autocomplete: sdkCompletionSource(t) }),
        phrases.of(phrasesIn(t)),
        autocompletion(),
        search({ top: true }),
        lintGutter(),
        editorTheme,
        highlighting,
        EditorView.lineWrapping,
        scrollerFocus,
        keymap.of([
          {
            key: 'Escape',
            run: () => {
              released = true
              return false
            },
          },
          { key: 'Tab', run: tab(indentMore), shift: tab(indentLess) },
          {
            key: 'Mod-s',
            preventDefault: true,
            run: () => {
              if (props.readOnly) return false
              emit('save')
              return true
            },
          },
          ...closeBracketsKeymap,
          ...completionKeymap,
          ...searchKeymap,
          ...lintKeymap,
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        EditorView.domEventHandlers({
          keydown(event) {
            if (event.key !== 'Escape' && event.key !== 'Tab') released = false
          },
        }),
        access.of(accessExtension()),
        labelling.of(labelExtension()),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return
          lastEmitted = update.state.doc.toString()
          emit('update:modelValue', lastEmitted)
        }),
      ],
    }),
  })
  applyProblems()
})

onBeforeUnmount(() => view?.destroy())

watch(
  () => props.modelValue,
  (value) => {
    if (!view || value === lastEmitted) return
    lastEmitted = value
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: value },
    })
  },
)

watch(
  () => props.readOnly,
  () => view?.dispatch({ effects: access.reconfigure(accessExtension()) }),
)
watch(
  () => props.label,
  () => view?.dispatch({ effects: labelling.reconfigure(labelExtension()) }),
)
watch(() => props.problems, applyProblems)
watch(
  current,
  () => view?.dispatch({ effects: phrases.reconfigure(phrasesIn(t)) }),
  { flush: 'post' },
)

function focus() {
  view?.focus()
}

function find() {
  if (!view) return
  view.focus()
  openSearchPanel(view)
}

function goTo(problem: ValidationProblem) {
  if (!view) return
  const position = positionOf(view.state.doc, problem)
  view.dispatch({
    selection: { anchor: position },
    effects: EditorView.scrollIntoView(position, { y: 'center' }),
  })
  view.focus()
}

defineExpose({ focus, find, goTo })
</script>

<template>
  <div
    ref="host"
    class="[&_.cm-editor]:max-h-[min(70vh,48rem)] [&_.cm-editor]:min-h-[16rem] [&_.cm-scroller]:overflow-auto"
    data-test="code-editor"
  ></div>
</template>
