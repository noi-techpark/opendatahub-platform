<script setup lang="ts">
import { Check, ExternalLink } from '@lucide/vue'
import {
  Alert,
  Button,
  CodePanel,
  CopyButton,
  Panel,
  Tag,
  focusRing,
  type CodeTab,
} from 'opendatahub-vue-design'
import {
  accessRequestFor,
  getDataPlan,
  labelIn,
  snippetLanguages,
  tokenEnv,
  type DataServiceSummary,
  type Distribution,
  type PlanText,
  type Recipe,
  type SnippetLanguage,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useSnippetLanguage } from '../../composables/use-snippet-language.ts'
import CodeText from './CodeText.vue'
import { tokenPageUrl } from './get-data.ts'

const props = defineProps<{
  distribution: Distribution
  /** The data service the distribution names, when it names one. */
  service?: DataServiceSummary
  /** The console's address, from the runtime configuration. */
  consoleUrl: string
}>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const language = useSnippetLanguage()

const plan = computed(() => getDataPlan(props.distribution, props.service))

const closedProviders = computed(() =>
  props.distribution.providers.filter((provider) => provider.closed),
)
const providerNames = computed(() =>
  new Intl.ListFormat(lang.value, { type: 'conjunction' }).format(
    closedProviders.value.map((provider) => provider.name),
  ),
)
const accessRequests = computed(() => {
  const requests = closedProviders.value.flatMap((provider) => {
    const request = accessRequestFor(provider)
    return request ? [{ name: provider.name, href: request.href }] : []
  })
  return requests.filter(
    (request, index) =>
      requests.findIndex((other) => other.href === request.href) === index,
  )
})

const serviceTitle = computed(() =>
  props.service
    ? (labelIn(props.service.title, lang.value) ?? props.service.id)
    : '',
)

const key = 'discovery.distribution.getData'
const planText = (entry: PlanText) => t(`${key}.plan.${entry.id}`, entry.values)

const tokenTag = {
  none: 'success',
  optional: 'muted',
  required: 'warning',
} as const

function tabs(recipe: Recipe): CodeTab[] {
  return snippetLanguages.map(({ id, label, syntax }) => ({
    value: id,
    label,
    language: syntax,
    code: recipe.code[id].code,
  }))
}

function needs(recipe: Recipe, id: SnippetLanguage) {
  const install = recipe.code[id].install
  if (!install) return undefined
  const label = id === 'curl' ? 'needs' : 'install'
  return { label: t(`${key}.${label}`), value: install }
}

const steps = ['stepCreate', 'stepPick', 'stepExport'] as const
// The code reads the token only where the API takes one, so the export step would be idle elsewhere.
const shownSteps = computed(() =>
  plan.value.token === 'none' ? steps.slice(0, 2) : steps,
)
const chip =
  'inline-block max-w-full rounded-control bg-surface-muted px-2 py-0.5 font-mono text-caption [overflow-wrap:anywhere]'
const linkClass = `inline-flex items-center gap-1.5 font-bold underline-offset-2 hover:underline ${focusRing}`
</script>

<template>
  <div class="flex min-w-0 flex-col gap-6" data-test="get-data">
    <header class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 class="text-title-md sm:text-title">{{ t(`${key}.title`) }}</h2>
        <Tag :tone="tokenTag[plan.token]">
          {{ t(`${key}.token.${plan.token}`) }}
        </Tag>
      </div>
      <p class="max-w-measure text-body-lg text-ink-muted">
        <CodeText :text="planText(plan.returns)" />
      </p>
    </header>

    <Alert
      :tone="plan.token === 'required' ? 'warning' : 'info'"
      :title="
        t(
          plan.token === 'required'
            ? `${key}.notice.requiredTitle`
            : `${key}.notice.optionalTitle`,
        )
      "
      data-test="token-notice"
    >
      <p v-if="plan.token === 'required'">
        {{
          t(
            closedProviders.length > 1
              ? `${key}.notice.requiredMany`
              : `${key}.notice.requiredOne`,
            { providers: providerNames },
          )
        }}
      </p>
      <p v-else-if="plan.token === 'optional'">
        <CodeText :text="t(`${key}.notice.optional`, { env: tokenEnv })" />
      </p>
      <p v-else>
        <CodeText :text="t(`${key}.notice.none`)" />
      </p>
      <ol
        :aria-label="t(`${key}.notice.stepsLabel`)"
        class="text-body-sm text-ink-muted mt-3 flex list-decimal flex-col gap-1 pl-5"
      >
        <li v-for="step in shownSteps" :key="step">
          <CodeText :text="t(`${key}.notice.${step}`, { env: tokenEnv })" />
        </li>
      </ol>
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <Button
          :variant="plan.token === 'required' ? 'primary' : 'secondary'"
          :href="tokenPageUrl(consoleUrl)"
        >
          {{ t(`${key}.notice.createToken`) }}
        </Button>
        <template v-if="plan.token === 'required'">
          <Button
            v-for="request in accessRequests"
            :key="request.href"
            :href="request.href"
          >
            {{
              accessRequests.length > 1
                ? t(`${key}.notice.requestAccessFor`, {
                    provider: request.name,
                  })
                : t(`${key}.notice.requestAccess`)
            }}
          </Button>
        </template>
      </div>
    </Alert>

    <section aria-labelledby="address-title" class="flex flex-col gap-2">
      <h3 id="address-title" class="text-body font-bold">
        {{ t(`${key}.address`) }}
      </h3>
      <div
        class="rounded-control border-line bg-surface-sunken flex min-w-0 flex-col gap-2 border p-3 sm:flex-row sm:items-center"
      >
        <code class="text-body-sm min-w-0 flex-1 break-all font-mono">{{
          distribution.accessURL
        }}</code>
        <CopyButton
          :value="distribution.accessURL"
          :label="t(`${key}.copyAddress`)"
          :copied-label="t('discovery.distribution.copied')"
          :failed-label="t('discovery.distribution.copyFailed')"
          variant="secondary"
        />
      </div>
    </section>

    <section
      v-for="recipe in plan.recipes"
      :key="recipe.id"
      :aria-labelledby="`recipe-${recipe.id}`"
      class="flex min-w-0 flex-col gap-3"
      :data-test="`recipe-${recipe.id}`"
    >
      <div>
        <h3 :id="`recipe-${recipe.id}`" class="text-body-lg font-bold">
          {{ planText(recipe.title) }}
        </h3>
        <p class="text-body text-ink-muted">{{ planText(recipe.summary) }}</p>
      </div>
      <CodePanel
        v-model:tab="language"
        :tabs="tabs(recipe)"
        :label="`${planText(recipe.title)}: ${t(`${key}.languageLabel`)}`"
        :line-numbers="false"
        :copy-label="t(`${key}.copyCode`)"
        :copied-label="t('discovery.distribution.copied')"
        :copy-failed-label="t('discovery.distribution.copyFailed')"
      />
      <dl
        class="text-body-sm flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:gap-x-6"
      >
        <div class="flex min-w-0 flex-wrap gap-x-2">
          <dt class="font-semibold">{{ t(`${key}.saveAs`) }}</dt>
          <dd :class="chip">{{ recipe.code[language].filename }}</dd>
        </div>
        <div
          v-if="needs(recipe, language)"
          class="flex min-w-0 flex-wrap gap-x-2"
        >
          <dt class="font-semibold">{{ needs(recipe, language)?.label }}</dt>
          <dd :class="chip">{{ needs(recipe, language)?.value }}</dd>
        </div>
        <div class="flex min-w-0 flex-wrap gap-x-2">
          <dt class="font-semibold">{{ t(`${key}.run`) }}</dt>
          <dd :class="chip">{{ recipe.code[language].run }}</dd>
        </div>
      </dl>
    </section>

    <div class="grid gap-5 lg:grid-cols-2">
      <Panel
        :title="t(`${key}.requestPanel`)"
        :heading-level="3"
        class="min-w-0"
      >
        <dl class="text-body flex flex-col gap-3">
          <div v-for="fact in plan.facts" :key="fact.label">
            <dt class="text-body-sm text-ink-muted font-semibold">
              {{ t(`${key}.facts.${fact.label}`) }}
            </dt>
            <dd class="[overflow-wrap:anywhere]">
              {{
                typeof fact.value === 'string'
                  ? fact.value
                  : planText(fact.value)
              }}
            </dd>
          </div>
        </dl>
      </Panel>
      <Panel :title="t(`${key}.knowPanel`)" :heading-level="3" class="min-w-0">
        <ul class="text-body flex flex-col gap-2.5">
          <li v-for="note in plan.notes" :key="note.id" class="flex gap-2">
            <Check
              class="text-ink-muted mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span class="min-w-0"><CodeText :text="planText(note)" /></span>
          </li>
        </ul>
        <ul
          v-if="plan.links.length"
          :aria-label="t(`${key}.links.label`)"
          class="border-line text-body mt-4 flex flex-col gap-1.5 border-t pt-4"
        >
          <li v-for="link in plan.links" :key="link.href">
            <a
              :href="link.href"
              target="_blank"
              rel="noopener noreferrer"
              :class="linkClass"
            >
              {{ t(`${key}.links.${link.kind}`, { service: serviceTitle }) }}
              <ExternalLink class="size-3.5 shrink-0" aria-hidden="true" />
            </a>
          </li>
        </ul>
      </Panel>
    </div>
  </div>
</template>
