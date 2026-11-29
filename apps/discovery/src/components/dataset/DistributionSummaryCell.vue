<script setup lang="ts">
import { Lock } from '@lucide/vue'
import { Tag } from 'opendatahub-vue-design'
import { licenseOf, noLicense, type Provider } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useLabels } from '../../composables/use-labels.ts'

const props = defineProps<{
  providers: Provider[]
  /** The cell shows the first provider, or the first license, with the rest as a count. */
  show: 'provider' | 'license'
}>()

const { t } = useMessages()
const labels = useLabels()

const first = computed(() => props.providers[0])
const licenses = computed(() => [
  ...new Set(props.providers.map((provider) => licenseOf(provider))),
])
const more = computed(
  () =>
    (props.show === 'provider'
      ? props.providers.length
      : licenses.value.length) - 1,
)
const anyClosed = computed(() => props.providers.some((p) => p.closed))

const entries = computed(() =>
  props.providers.map((provider) =>
    props.show === 'provider'
      ? [
          provider.name,
          provider.technicalProvider &&
            t('discovery.dataset.table.via', {
              name: provider.technicalProvider,
            }),
          provider.closed && t('discovery.dataset.table.closed'),
        ]
          .filter(Boolean)
          .join(', ')
      : `${labels.license(licenseOf(provider))} (${provider.name})`,
  ),
)

const second = computed(() => {
  const provider = first.value
  if (!provider) return ''
  if (props.show === 'provider') {
    return provider.technicalProvider &&
      provider.technicalProvider !== provider.name
      ? t('discovery.dataset.table.via', { name: provider.technicalProvider })
      : ''
  }
  if (props.providers.length > 1) {
    return t('discovery.dataset.table.providerCount', {
      count: props.providers.length,
    })
  }
  return provider.closed ? t('discovery.dataset.table.closed') : ''
})
</script>

<template>
  <span v-if="!first" class="text-ink-muted">—</span>
  <div v-else class="min-w-0 leading-tight">
    <span class="sr-only">{{ entries.join('; ') }}</span>
    <div class="min-w-0" aria-hidden="true" :title="entries.join('\n')">
      <div class="flex min-w-0 items-center gap-1.5">
        <template v-if="show === 'provider'">
          <span class="truncate font-semibold">{{ first.name }}</span>
          <Lock
            v-if="anyClosed"
            class="text-ink-muted size-3.5 shrink-0"
            aria-hidden="true"
          />
        </template>
        <template v-else>
          <Tag v-if="licenses[0] === noLicense" tone="warning" class="shrink-0">
            {{ labels.license(noLicense) }}
          </Tag>
          <span v-else class="text-body-sm truncate font-mono">
            {{ licenses[0] }}
          </span>
        </template>
        <span
          v-if="more > 0"
          class="rounded-inner bg-surface-muted text-caption text-ink-muted shrink-0 px-1"
        >
          +{{ more }}
        </span>
      </div>
      <span
        v-if="second"
        class="text-caption text-ink-muted mt-0.5 block truncate"
      >
        {{ second }}
      </span>
    </div>
  </div>
</template>
