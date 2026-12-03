<script setup lang="ts">
import { Check, ExternalLink } from '@lucide/vue'
import {
  Alert,
  Button,
  CopyButton,
  Panel,
  Tabs,
  Tag,
  focusRing,
  type TabItem,
} from 'opendatahub-vue-design'
import {
  accessPlanOf,
  accessRequestPath,
  getDataPlan,
  labelIn,
  tokenEnv,
  type DataServiceSummary,
  type Distribution,
  type PlanText,
} from '@opendatahub/catalog-ui'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useSnippetLanguage } from '../../composables/use-snippet-language.ts'
import CodeText from './CodeText.vue'
import SnippetRecipe from './SnippetRecipe.vue'
import ProviderNames from '../provider/ProviderNames.vue'
import { getDataUrl } from '../../views/get-data.url.ts'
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
const waysUrl = useUrlState(getDataUrl, { router: useRouter() })

const plan = computed(() => getDataPlan(props.distribution, props.service))

const accessPlan = computed(() => accessPlanOf([props.distribution]))
const deciderCount = computed(
  () => accessPlan.value.providers.length + (accessPlan.value.unnamed ? 1 : 0),
)
const requestHref = computed(() =>
  accessPlan.value.targets.length
    ? accessRequestPath('distribution', props.distribution.id)
    : undefined,
)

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

const wayTabs = computed<TabItem[]>(() =>
  plan.value.recipes.map((recipe) => ({
    value: recipe.id,
    label: planText(recipe.title),
  })),
)
// The way chosen in the link, else the first the distribution has.
const way = computed({
  get: () =>
    plan.value.recipes.find((recipe) => recipe.id === waysUrl.state.value.way)
      ?.id ?? plan.value.recipes[0]?.id,
  set: (next: string | undefined) => waysUrl.set({ way: next as never }),
})

const steps = ['stepCreate', 'stepPick', 'stepExport'] as const
// The code reads the token only where the API takes one, so the export step would be idle elsewhere.
const shownSteps = computed(() =>
  plan.value.token === 'none' ? steps.slice(0, 2) : steps,
)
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
      <I18nT
        v-if="plan.token === 'required'"
        :keypath="
          deciderCount > 1
            ? `${key}.notice.requiredMany`
            : `${key}.notice.requiredOne`
        "
        tag="p"
        scope="global"
      >
        <template #providers>
          <ProviderNames
            :providers="accessPlan.providers"
            :unnamed="accessPlan.unnamed"
          />
        </template>
      </I18nT>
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
          v-if="plan.token === 'required' && requestHref"
          variant="primary"
          :href="requestHref"
        >
          {{ t('discovery.access.request') }}
        </Button>
        <Button
          :variant="
            plan.token === 'required' && !requestHref ? 'primary' : 'secondary'
          "
          :href="tokenPageUrl(consoleUrl)"
        >
          {{ t(`${key}.notice.createToken`) }}
        </Button>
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
          icon-only
          :value="distribution.accessURL"
          :label="t(`${key}.copyAddress`)"
          :copied-label="t('discovery.distribution.copied')"
          :failed-label="t('discovery.distribution.copyFailed')"
        />
      </div>
    </section>

    <Tabs
      v-if="plan.recipes.length > 1"
      v-model="way"
      :tabs="wayTabs"
      :label="t(`${key}.waysLabel`)"
    >
      <template v-for="recipe in plan.recipes" :key="recipe.id" #[recipe.id]>
        <SnippetRecipe
          v-model:language="language"
          :recipe="recipe"
          :text="planText"
        />
      </template>
    </Tabs>
    <section
      v-else-if="plan.recipes[0]"
      :aria-labelledby="`recipe-${plan.recipes[0].id}`"
      class="flex flex-col gap-3"
    >
      <h3 :id="`recipe-${plan.recipes[0].id}`" class="text-body-lg font-bold">
        {{ planText(plan.recipes[0].title) }}
      </h3>
      <SnippetRecipe
        v-model:language="language"
        :recipe="plan.recipes[0]"
        :text="planText"
      />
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
            <a :href="link.href" data-test="service-link" :class="linkClass">
              {{ t(`${key}.links.${link.kind}`, { service: serviceTitle }) }}
              <ExternalLink class="size-3.5 shrink-0" aria-hidden="true" />
            </a>
          </li>
        </ul>
      </Panel>
    </div>
  </div>
</template>
