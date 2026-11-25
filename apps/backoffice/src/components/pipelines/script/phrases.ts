import { EditorState, type Extension } from '@codemirror/state'
import type { Translate } from './text.ts'

// CodeMirror looks its interface text up by these English phrases.
export function phrasesIn(t: Translate): Extension {
  return EditorState.phrases.of({
    Find: t('backoffice.pipelines.scriptCode.phrases.find'),
    Replace: t('backoffice.pipelines.scriptCode.phrases.replace'),
    next: t('backoffice.pipelines.scriptCode.phrases.next'),
    previous: t('backoffice.pipelines.scriptCode.phrases.previous'),
    all: t('backoffice.pipelines.scriptCode.phrases.all'),
    'match case': t('backoffice.pipelines.scriptCode.phrases.matchCase'),
    regexp: t('backoffice.pipelines.scriptCode.phrases.regexp'),
    'by word': t('backoffice.pipelines.scriptCode.phrases.byWord'),
    replace: t('backoffice.pipelines.scriptCode.phrases.replaceOne'),
    'replace all': t('backoffice.pipelines.scriptCode.phrases.replaceAll'),
    close: t('backoffice.pipelines.scriptCode.phrases.close'),
    'Go to line': t('backoffice.pipelines.scriptCode.phrases.goToLine'),
    go: t('backoffice.pipelines.scriptCode.phrases.go'),
    'current match': t('backoffice.pipelines.scriptCode.phrases.currentMatch'),
    'on line': t('backoffice.pipelines.scriptCode.phrases.onLine'),
    'replaced $ matches': t(
      'backoffice.pipelines.scriptCode.phrases.replacedMatches',
    ),
    'replaced match on line $': t(
      'backoffice.pipelines.scriptCode.phrases.replacedMatch',
    ),
    Diagnostics: t('backoffice.pipelines.scriptCode.phrases.diagnostics'),
    'No diagnostics': t(
      'backoffice.pipelines.scriptCode.phrases.noDiagnostics',
    ),
    Completions: t('backoffice.pipelines.scriptCode.phrases.completions'),
    'Control character': t(
      'backoffice.pipelines.scriptCode.phrases.controlCharacter',
    ),
    '$ unchanged lines': t(
      'backoffice.pipelines.scriptCode.phrases.unchangedLines',
    ),
    'folded code': t('backoffice.pipelines.scriptCode.phrases.foldedCode'),
    to: t('backoffice.pipelines.scriptCode.phrases.to'),
    unfold: t('backoffice.pipelines.scriptCode.phrases.unfold'),
    'Selection deleted': t(
      'backoffice.pipelines.scriptCode.phrases.selectionDeleted',
    ),
  })
}
