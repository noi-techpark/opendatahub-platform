<script setup lang="ts">
import { Mail } from '@lucide/vue'
import {
  Alert,
  Breadcrumb,
  Button,
  CopyButton,
  PageHeader,
  SummaryList,
  type BreadcrumbItem,
  type SummaryItem,
} from 'opendatahub-vue-design'
import {
  accessMailsOf,
  hasDeciders,
  type AccessPlan,
} from '@opendatahub/catalog-ui'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useAppConfig } from '../../composables/use-app-config.ts'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import ProviderNames from '../provider/ProviderNames.vue'

const props = defineProps<{
  /** What is asked for, by name: the heading's "to ..." and the title of the back link. */
  title: string
  /** The trail to the page, ending before the page itself. */
  trail: BreadcrumbItem[]
  /** Where "Cancel" leads: the page of the thing asked for. */
  backHref: string
  /** What the request is for, in the row "Data". */
  what: string
  /** The dataset the request is for, named in the email. */
  dataset: { id: string; title: string }
  /** The distribution, when the request is for one; the email asks for the dataset's otherwise. */
  distribution?: { id: string; title: string }
  plan: AccessPlan
}>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const config = useAppConfig()

const names = (list: string[]) =>
  new Intl.ListFormat(lang.value, { type: 'conjunction' }).format(list)
const needed = computed(() => hasDeciders(props.plan))
const mails = computed(() =>
  accessMailsOf(props.plan, {
    lang: lang.value,
    helpEmail: config.helpEmail,
    dataset: props.dataset,
    distribution: props.distribution,
    pageUrl: new URL(props.backHref, config.appUrls.discovery).href,
  }),
)
const many = computed(
  () => props.plan.providers.length + (props.plan.unnamed ? 1 : 0) > 1,
)

/** A row the list draws itself rather than as text. */
interface Row extends SummaryItem {
  kind?: 'deciders'
}
// The value slot hands back the very object of `summary`, so its kind is there.
const kindOf = (row: SummaryItem) => (row as Row).kind

const summary = computed<Row[]>(() => [
  { label: t('discovery.request.what'), value: props.what },
  { label: t('discovery.request.decidedBy'), kind: 'deciders' },
  {
    label: t('discovery.request.goesTo'),
    value: names(mails.value.map((mail) => mail.to)),
  },
])

const crumbs = computed<BreadcrumbItem[]>(() => [
  ...props.trail,
  { label: t('discovery.request.title') },
])
</script>

<template>
  <div class="flex max-w-3xl flex-col gap-8">
    <PageHeader
      :title="t('discovery.request.title')"
      :description="t('discovery.request.to', { title })"
    >
      <template #breadcrumb>
        <Breadcrumb
          size="sm"
          :label="t('discovery.request.breadcrumb')"
          :items="crumbs"
        />
      </template>
    </PageHeader>

    <template v-if="!needed">
      <Alert tone="info" :title="t('discovery.request.notNeededTitle')">
        {{ t('discovery.request.notNeededBody') }}
      </Alert>
      <p>
        <Button :href="backHref">
          {{ t('discovery.request.back', { title }) }}
        </Button>
      </p>
    </template>

    <template v-else>
      <SummaryList :items="summary">
        <template #value="{ item }">
          <ProviderNames
            v-if="kindOf(item) === 'deciders'"
            :providers="plan.providers"
            :unnamed="plan.unnamed"
          />
          <template v-else>{{ item.value }}</template>
        </template>
      </SummaryList>

      <section class="flex flex-col gap-3" aria-labelledby="next-title">
        <h2 id="next-title" class="text-title-md">
          {{ t('discovery.request.nextTitle') }}
        </h2>
        <ol class="text-body flex list-decimal flex-col gap-1.5 pl-5">
          <li v-if="mails.length === 1">
            {{ t('discovery.request.nextSendEmail', { target: mails[0]!.to }) }}
          </li>
          <li v-else>{{ t('discovery.request.nextSendMany') }}</li>
          <I18nT
            :keypath="
              many
                ? 'discovery.request.nextDecideMany'
                : 'discovery.request.nextDecide'
            "
            tag="li"
            scope="global"
          >
            <template #providers>
              <ProviderNames
                :providers="plan.providers"
                :unnamed="plan.unnamed"
              />
            </template>
          </I18nT>
          <li>{{ t('discovery.request.nextUse') }}</li>
        </ol>
      </section>

      <ul class="flex flex-col gap-6">
        <li
          v-for="(mail, index) in mails"
          :key="mail.to"
          class="flex flex-col gap-2"
        >
          <p v-if="mails.length > 1" class="text-body font-bold">
            {{
              t('discovery.request.forProviders', {
                providers: names(mail.providers),
              })
            }}
          </p>
          <p class="text-body flex flex-wrap items-center gap-x-2">
            <span class="text-ink-muted">{{
              t('discovery.request.recipient')
            }}</span>
            <span class="break-all font-mono">{{ mail.to }}</span>
            <CopyButton
              icon-only
              :value="mail.to"
              :label="t('discovery.request.copyAddress')"
              :copied-label="t('discovery.request.addressCopied')"
              :failed-label="t('discovery.request.addressFailed')"
            />
          </p>
          <div>
            <Button
              :variant="index === 0 ? 'primary' : 'secondary'"
              :href="mail.href"
            >
              <template #leading>
                <Mail class="size-4" aria-hidden="true" />
              </template>
              {{ t('discovery.request.sendRequest') }}
            </Button>
          </div>
          <p class="text-body-sm text-ink-muted">
            {{ t('discovery.request.noteEmail') }}
          </p>
        </li>
      </ul>
      <p>
        <Button variant="link" :href="backHref">
          {{ t('discovery.request.cancel') }}
        </Button>
      </p>
    </template>
  </div>
</template>
