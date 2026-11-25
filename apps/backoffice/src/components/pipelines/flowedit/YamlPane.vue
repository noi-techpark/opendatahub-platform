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
  HighlightStyle,
  bracketMatching,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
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
import { yaml } from '@codemirror/lang-yaml'
import { tags } from '@lezer/highlight'
import type { ValidationProblem } from '../../../composables/engine-types.ts'
import { diagnosticsFor, positionOf } from '../script/problems.ts'
import { editorTheme, highlighting } from '../script/theme.ts'
import { changeBetween } from './text-change.ts'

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

const host = ref<HTMLDivElement>()
let view: EditorView | undefined
let lastEmitted = props.modelValue

const access = new Compartment()
const labelling = new Compartment()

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

const keys = syntaxHighlighting(
  HighlightStyle.define([
    {
      tag: tags.definition(tags.propertyName),
      color: 'rgb(var(--color-accent-strong))',
      fontWeight: '600',
    },
  ]),
)

const accessExtension = () => [
  EditorState.readOnly.of(props.readOnly),
  EditorView.contentAttributes.of({ 'aria-readonly': String(props.readOnly) }),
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
        indentUnit.of('  '),
        yaml(),
        autocompletion(),
        search({ top: true }),
        lintGutter(),
        editorTheme,
        highlighting,
        keys,
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ tabindex: '0' }),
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

// A change that came from the canvas or a form touches the lines it edited only, so the cursor
// and the scroll position of the author stay where they are.
watch(
  () => props.modelValue,
  (value) => {
    if (!view || value === lastEmitted) return
    lastEmitted = value
    const change = changeBetween(view.state.doc.toString(), value)
    if (change) view.dispatch({ changes: change })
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

function focus() {
  view?.focus()
}

function find() {
  if (!view) return
  view.focus()
  openSearchPanel(view)
}

function goTo(place: { line: number; column?: number | null }) {
  if (!view) return
  const position = positionOf(view.state.doc, {
    path: '',
    message: '',
    line: place.line,
    ...(place.column ? { column: place.column } : {}),
  })
  view.dispatch({
    selection: { anchor: position },
    effects: EditorView.scrollIntoView(position, { y: 'center' }),
  })
  view.focus()
}

// Scrolls to a line without taking the focus from the pane the author is working in.
function reveal(line: number) {
  if (!view) return
  const position = view.state.doc.line(
    Math.min(Math.max(line, 1), view.state.doc.lines),
  ).from
  view.dispatch({
    selection: { anchor: position },
    effects: EditorView.scrollIntoView(position, { y: 'start', yMargin: 24 }),
  })
}

defineExpose({ focus, find, goTo, reveal })
</script>

<template>
  <div
    ref="host"
    class="[&_.cm-editor]:min-h-[24rem] [&_.cm-scroller]:max-h-[40rem]"
    data-testid="yaml-editor"
  ></div>
</template>
