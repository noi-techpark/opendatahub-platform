import { englishText, type Translate } from './text.ts'

// Dotted kebab-case segments: `<area>.<name>`.
export const SCRIPT_NAME =
  /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*$/

export function scriptNameProblem(
  name: string,
  taken: string[],
  t: Translate = englishText,
): string {
  const typed = name.trim()
  if (!SCRIPT_NAME.test(typed))
    return t('backoffice.pipelines.scriptCode.name.shape')
  if (taken.includes(typed))
    return t('backoffice.pipelines.scriptCode.name.taken', { name: typed })
  return ''
}

// A skeleton on the opendatahub_flow SDK: what it reads and what it gives is declared in the
// docstring and in the outputs of the step that runs it.
export function starterScript(name: string): string {
  return `"""${name}: say in one line what the script computes.

Inputs
  records  file  The records to read, wired in the step's inputs.

Outputs
  result   object  What the script gives to the steps after it.
"""

from opendatahub_flow import step


@step
def main(ctx):
    total = 0
    with ctx.inputs.open("records") as records:
        for _line in records:
            total += 1
    ctx.log.info(f"read {total} records")
    ctx.outputs.set("result", {"records": total})
`
}

export const STARTER_OUTPUTS = {
  result: { type: 'object', description: 'What the script computes.' },
} as const
