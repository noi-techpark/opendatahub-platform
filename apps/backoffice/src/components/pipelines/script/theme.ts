import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { EditorView, ViewPlugin } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { styleNonce } from './csp-nonce.ts'

// Every colour is a design-system token read as a CSS variable. The editor is a light theme to
// CodeMirror, so these rules replace its light defaults at equal specificity.
const token = (name: string, alpha?: number) =>
  alpha === undefined
    ? `rgb(var(--color-${name}))`
    : `rgb(var(--color-${name}) / ${alpha})`

const fontStack =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'

const theme = EditorView.theme(
  {
    '&': {
      color: token('ink'),
      backgroundColor: token('surface'),
      fontSize: '0.875rem',
      border: `1px solid ${token('line')}`,
      borderRadius: '0.25rem',
    },
    '&.cm-focused': {
      outline: `2px solid ${token('focus')}`,
      outlineOffset: '2px',
    },
    '.cm-scroller': { fontFamily: fontStack, lineHeight: '1.5' },
    '.cm-content': { padding: '0.5rem 0', caretColor: token('ink') },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: token('ink') },
    '.cm-gutters': {
      backgroundColor: token('surface-sunken'),
      color: token('ink-muted'),
      borderRight: `1px solid ${token('line')}`,
    },
    '.cm-activeLine': { backgroundColor: token('accent', 0.08) },
    '.cm-activeLineGutter': {
      backgroundColor: token('surface-muted'),
      color: token('ink'),
    },
    '.cm-selectionBackground': {
      backgroundColor: token('accent-strong', 0.22),
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground':
      { backgroundColor: token('accent-strong', 0.3) },
    '.cm-specialChar': { color: token('danger') },
    '.cm-matchingBracket': {
      backgroundColor: token('accent', 0.2),
      outline: `1px solid ${token('accent')}`,
    },
    '.cm-nonmatchingBracket': {
      backgroundColor: token('danger', 0.2),
      outline: `1px solid ${token('danger')}`,
    },
    '.cm-searchMatch': {
      backgroundColor: token('warning', 0.25),
      outline: `1px solid ${token('warning')}`,
    },
    '.cm-searchMatch-selected': {
      backgroundColor: token('accent-strong', 0.3),
      outline: `2px solid ${token('accent-strong')}`,
    },
    '.cm-selectionMatch': { backgroundColor: token('accent', 0.18) },
    '.cm-snippetField': { backgroundColor: token('accent-strong', 0.18) },
    '.cm-panels': {
      backgroundColor: token('surface-sunken'),
      color: token('ink'),
    },
    '.cm-panels-top': { borderBottom: `1px solid ${token('line')}` },
    '.cm-panels-bottom': { borderTop: `1px solid ${token('line')}` },
    '.cm-panel.cm-search': { padding: '0.5rem' },
    '.cm-button': {
      backgroundImage: 'none',
      backgroundColor: token('surface'),
      color: token('accent-strong'),
      border: `1px solid ${token('line')}`,
      borderRadius: '0.25rem',
      padding: '0.125rem 0.5rem',
    },
    '.cm-button:hover': { backgroundColor: token('surface-muted') },
    '.cm-button:active': { backgroundImage: 'none' },
    '.cm-textfield': {
      backgroundColor: token('surface'),
      color: token('ink'),
      border: `1px solid ${token('line')}`,
      borderRadius: '0.25rem',
      padding: '0.125rem 0.375rem',
    },
    '.cm-panel.cm-search label': { color: token('ink') },
    '.cm-panel.cm-search [name=close]': {
      color: token('ink'),
      backgroundColor: 'transparent',
    },
    '.cm-tooltip': {
      fontFamily: 'inherit',
      backgroundColor: token('surface'),
      color: token('ink'),
      border: `1px solid ${token('line')}`,
      borderRadius: '0.25rem',
      boxShadow: '0 4px 12px rgb(0 0 0 / 0.2)',
    },
    '.cm-tooltip .cm-tooltip-arrow:before': {
      borderTopColor: token('line'),
      borderBottomColor: token('line'),
    },
    '.cm-tooltip .cm-tooltip-arrow:after': {
      borderTopColor: token('surface'),
      borderBottomColor: token('surface'),
    },
    '.cm-tooltip-autocomplete ul li[aria-selected]': {
      backgroundColor: token('primary'),
      color: token('on-primary'),
    },
    '.cm-tooltip-autocomplete-disabled ul li[aria-selected]': {
      backgroundColor: token('surface-muted'),
      color: token('ink'),
    },
    '.cm-completionDetail': { color: 'inherit', opacity: '0.85' },
    '.cm-completionInfo': {
      backgroundColor: token('surface'),
      color: token('ink'),
      padding: '0.25rem 0.5rem',
    },
    '.cm-diagnostic': { padding: '0.25rem 0.5rem' },
    '.cm-diagnostic-error': { borderLeft: `4px solid ${token('danger')}` },
    '.cm-lintRange-error': {
      backgroundImage: 'none',
      textDecoration: `underline wavy ${token('danger')}`,
      textUnderlineOffset: '3px',
    },
    '.cm-lintRange-active': { backgroundColor: token('danger', 0.18) },
    '.cm-panel.cm-panel-lint ul': { backgroundColor: token('surface-sunken') },
    '.cm-changedLine, .cm-inlineChangedLine': {
      backgroundColor: token('success-soft'),
    },
    '&.cm-merge-a .cm-changedLine, .cm-deletedChunk': {
      backgroundColor: token('danger-soft'),
    },
    '&.cm-merge-a .cm-changedText, .cm-deletedChunk .cm-deletedText': {
      background: `linear-gradient(${token('danger', 0.7)}, ${token('danger', 0.7)}) bottom/100% 2px no-repeat`,
    },
    '&.cm-merge-b .cm-changedText': {
      background: `linear-gradient(${token('accent')}, ${token('accent')}) bottom/100% 2px no-repeat`,
    },
    '&.cm-merge-b .cm-deletedText': { background: token('danger-soft') },
    '&.cm-merge-a .cm-changedLineGutter, .cm-deletedLineGutter': {
      background: token('danger'),
    },
    '&.cm-merge-b .cm-changedLineGutter': { background: token('accent') },
    '.cm-inlineChangedLineGutter': { background: token('accent-strong') },
    '.cm-collapsedLines': {
      color: token('ink-muted'),
      background: token('surface-sunken'),
    },
  },
  { dark: false },
)

export const editorTheme: Extension = [theme, styleNonce()]

// An editor with a capped height scrolls inside itself, and a scrollable region has to be reachable
// from the keyboard; the editable content alone does not count as focusable for assistive checks.
export const scrollerFocus = ViewPlugin.fromClass(
  class {
    constructor(view: EditorView) {
      view.scrollDOM.tabIndex = 0
    }
  },
)

// Token colours pass 4.5:1 on the editor surface.
export const highlighting = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [tags.keyword, tags.operatorKeyword], color: token('chart-5') },
    { tag: [tags.self, tags.null, tags.bool], color: token('chart-5') },
    { tag: [tags.string, tags.special(tags.string)], color: token('chart-3') },
    { tag: tags.number, color: token('warning') },
    {
      tag: [tags.comment, tags.docComment],
      color: token('ink-muted'),
      fontStyle: 'italic',
    },
    {
      tag: [
        tags.function(tags.variableName),
        tags.definition(tags.variableName),
      ],
      color: token('accent-strong'),
      fontWeight: '600',
    },
    { tag: [tags.className, tags.typeName], color: token('accent-strong') },
    { tag: tags.meta, color: token('warning') },
    { tag: [tags.operator, tags.punctuation], color: token('ink-muted') },
    { tag: tags.invalid, color: token('danger') },
  ]),
)
