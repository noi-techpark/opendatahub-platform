import { tryItCode } from './try-it.ts'
import type { TryIt } from './try-it.ts'
import { text } from './plan-text.ts'
import type { PlanLink, PlanText, Recipe } from './plan-text.ts'
import { languageIds } from './types.ts'
import type { Language, SnippetCode, Target, TokenMode } from './types.ts'
import { fileStem } from './util.ts'

/** What a plan is built from: the target, how its API takes a token, and the links of its data service. */
export interface PlanContext {
  d: Target
  token: TokenMode
  links: PlanLink[]
}

export function buildCode(
  code: (language: Language) => SnippetCode,
): Record<Language, SnippetCode> {
  return Object.fromEntries(
    languageIds.map((language) => [language, code(language)]),
  ) as Record<Language, SnippetCode>
}

/** The shortest request for the first records, in its own recipe before the one that gets everything. */
export function tryRecipe(
  { d, token }: Pick<PlanContext, 'd' | 'token'>,
  summary: PlanText,
  spec: Pick<TryIt, 'url' | 'field'>,
): Recipe {
  return {
    id: 'try',
    title: text('recipe.try'),
    summary,
    code: buildCode((language) =>
      tryItCode[language]({
        ...spec,
        mode: token,
        stem: `${fileStem(d)}-try`,
      }),
    ),
  }
}
