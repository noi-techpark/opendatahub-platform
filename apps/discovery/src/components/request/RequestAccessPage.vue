<script setup lang="ts">
import { Key } from '@lucide/vue'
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
import type { AccessPlan } from '@opendatahub/catalog-ui'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import CodeText from '../distribution/CodeText.vue'

const props = defineProps<{
  /** What is asked for, by name: the heading's "to ..." and the title of the back link. */
  title: string
  /** The trail to the page, ending before the page itself. */
  trail: BreadcrumbItem[]
  /** Where "Cancel" leads: the page of the thing asked for. */
  backHref: string
  /** What the request is for, in the row "Data". */
  what: string
  /** The identifier to quote, so the request names the data exactly. */
  reference: string
  plan: AccessPlan
}>()

const { t } = useMessages()
const { lang } = useContentLanguage()

const providers = computed(() =>
  new Intl.ListFormat(lang.value, { type: 'conjunction' }).format(
    props.plan.providers,
  ),
)
const names = (list: string[]) =>
  new Intl.ListFormat(lang.value, { type: 'conjunction' }).format(list)
const needed = computed(() => props.plan.providers.length > 0)
const targets = computed(() => props.plan.targets)
const many = computed(() => props.plan.providers.length > 1)

const summary = computed<SummaryItem[]>(() => [
  { label: t('discovery.request.what'), value: props.what },
  { label: t('discovery.request.decidedBy'), value: providers.value },
  ...(targets.value.length
    ? [
        {
          label: t('discovery.request.goesTo'),
          value: names(targets.value.map((target) => target.target)),
        },
      ]
    : []),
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
      <SummaryList :items="summary" />

      <section class="flex flex-col gap-3" aria-labelledby="write-title">
        <h2 id="write-title" class="text-title-md">
          {{ t('discovery.request.writeTitle') }}
        </h2>
        <ul class="text-body flex list-disc flex-col gap-1.5 pl-5">
          <li>{{ t('discovery.request.writeWho') }}</li>
          <li>{{ t('discovery.request.writeUse') }}</li>
          <li>{{ t('discovery.request.writeAccount') }}</li>
          <li>
            <I18nT
              keypath="discovery.request.writeData"
              tag="span"
              scope="global"
            >
              <template #reference>
                <CodeText :text="`\`${reference}\``" />
                <CopyButton
                  class="ml-2 align-middle"
                  variant="secondary"
                  :value="reference"
                  :label="t('discovery.request.copyReference')"
                  :copied-label="t('discovery.request.referenceCopied')"
                  :failed-label="t('discovery.request.referenceFailed')"
                />
              </template>
            </I18nT>
          </li>
        </ul>
      </section>

      <section class="flex flex-col gap-3" aria-labelledby="next-title">
        <h2 id="next-title" class="text-title-md">
          {{ t('discovery.request.nextTitle') }}
        </h2>
        <ol class="text-body flex list-decimal flex-col gap-1.5 pl-5">
          <li v-if="targets.length === 1">
            {{
              targets[0]!.kind === 'email'
                ? t('discovery.request.nextSendEmail', {
                    target: targets[0]!.target,
                  })
                : t('discovery.request.nextSendWeb', {
                    target: targets[0]!.target,
                  })
            }}
          </li>
          <li v-else-if="targets.length > 1">
            {{ t('discovery.request.nextSendMany') }}
          </li>
          <li>
            {{
              t(
                many
                  ? 'discovery.request.nextDecideMany'
                  : 'discovery.request.nextDecide',
                { providers },
              )
            }}
          </li>
          <li>{{ t('discovery.request.nextUse') }}</li>
        </ol>
      </section>

      <Alert v-if="plan.withoutTarget.length" tone="warning">
        {{
          t(
            plan.withoutTarget.length > 1
              ? 'discovery.request.noWhereMany'
              : 'discovery.request.noWhereOne',
            { providers: names(plan.withoutTarget) },
          )
        }}
      </Alert>
      <ul v-if="targets.length" class="flex flex-col gap-5">
        <li
          v-for="(target, index) in targets"
          :key="target.href"
          class="flex flex-col gap-2"
        >
          <p v-if="targets.length > 1" class="text-body font-bold">
            {{
              t('discovery.request.forProviders', {
                providers: names(target.providers),
              })
            }}
          </p>
          <div>
            <Button
              :variant="index === 0 ? 'primary' : 'secondary'"
              :href="target.href"
            >
              <template #leading>
                <Key class="size-4" aria-hidden="true" />
              </template>
              {{
                target.kind === 'email'
                  ? t('discovery.request.continueEmail', {
                      target: target.target,
                    })
                  : t('discovery.request.continueWeb', {
                      target: target.target,
                    })
              }}
            </Button>
          </div>
          <p class="text-body-sm text-ink-muted">
            {{
              target.kind === 'email'
                ? t('discovery.request.noteEmail')
                : t('discovery.request.noteWeb', { target: target.target })
            }}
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
