<script setup lang="ts">
import { FactList } from 'opendatahub-vue-design'
import type { FactItem } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { Pending } from '../../composables/use-add-flow.ts'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import { useAppContext } from '../../context.ts'
import { describeOptions } from '../../dashboard/store-options.ts'
import type { Fact } from '../../dashboard/summary.ts'

const props = defineProps<{
  pending: Pending
  /** What the pin's tool said about its view, worded by the page. */
  facts: Fact[]
}>()

const { t } = useMessages()
const text = useManifestText()
const { config } = useAppContext()

const items = computed<FactItem[]>(() => {
  const { store, origin, manifest } = props.pending
  if (store) {
    const link = describeOptions(props.pending.given ?? {})
    return [
      {
        label: t('dashboard.rail.about.comesFrom'),
        value: t('dashboard.rail.about.store'),
      },
      {
        label: t('dashboard.rail.about.component'),
        value: store.ref.tag,
        mono: true,
      },
      {
        label: t('dashboard.store.details.version'),
        value: store.ref.version,
        mono: true,
      },
      {
        label: t('dashboard.store.details.publisher'),
        value: store.publisher || t('dashboard.store.details.publisherUnknown'),
      },
      {
        label: t('dashboard.store.details.runsIn'),
        value:
          config.storeWidgets?.isolation === 'dom'
            ? t('dashboard.rail.about.runsDom')
            : t('dashboard.rail.about.runsFrame'),
      },
      ...(link.length > 0
        ? [
            {
              label: t('dashboard.store.details.fromLink'),
              value: link.map(([key, value]) => `${key} = ${value}`).join(', '),
              mono: true,
            },
          ]
        : []),
    ]
  }
  if (origin) {
    return [
      {
        label: t('dashboard.rail.about.comesFrom'),
        value: t('dashboard.rail.source.pin', {
          tool: t(`dashboard.pin.tools.${origin.tool}` as MessageKey),
          kind: t(`dashboard.pin.kinds.${origin.kind}` as MessageKey),
        }),
      },
      ...props.facts,
    ]
  }
  return [
    { label: t('dashboard.rail.about.kind'), value: text.title(manifest) },
    {
      label: t('dashboard.rail.about.madeBy'),
      value: t('dashboard.rail.about.madeByValue'),
    },
  ]
})
</script>

<template>
  <section class="flex flex-col gap-3" aria-labelledby="about-widget">
    <h3 id="about-widget" class="text-body font-bold">
      {{ t('dashboard.rail.about.title') }}
    </h3>
    <FactList :items="items" />
    <p v-if="pending.origin?.fixed.length" class="text-body-sm text-ink-muted">
      {{ t('dashboard.rail.about.viewOwns') }}
    </p>
    <p v-if="pending.origin" class="text-body-sm text-ink-muted">
      {{
        t('dashboard.rail.about.unverified', {
          tool: t(`dashboard.pin.tools.${pending.origin.tool}` as MessageKey),
        })
      }}
    </p>
  </section>
</template>
