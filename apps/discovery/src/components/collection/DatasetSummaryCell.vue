<script setup lang="ts">
import { MorePopover } from 'opendatahub-vue-design'
import { licenseOf, type Provider } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useLicenseText } from '../../composables/use-license-text.ts'

const props = defineProps<{
  providers: Provider[]
  /** The cell shows the first provider, or the first license, with the rest in a popover. */
  show: 'provider' | 'license'
}>()

const { t } = useMessages()
const licenseText = useLicenseText()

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

const viaTechnical = (provider: Provider) =>
  provider.technicalProvider
    ? t('discovery.collection.table.via', { name: provider.technicalProvider })
    : ''

const entries = computed(() =>
  props.providers.map((provider) =>
    props.show === 'provider'
      ? [provider.name, viaTechnical(provider)].filter(Boolean).join(', ')
      : `${licenseText(provider)} (${provider.name})`,
  ),
)

const second = computed(() => {
  const provider = first.value
  if (!provider) return ''
  if (props.show === 'provider') {
    return provider.technicalProvider !== provider.name
      ? viaTechnical(provider)
      : ''
  }
  return props.providers.length > 1
    ? t('discovery.collection.table.providerCount', {
        count: props.providers.length,
      })
    : ''
})
</script>

<template>
  <span v-if="!first" class="text-ink-muted">—</span>
  <div v-else class="min-w-0 leading-tight">
    <div class="flex min-w-0 items-center gap-1.5">
      <span v-if="show === 'provider'" class="truncate font-semibold">{{
        first.name
      }}</span>
      <span v-else class="text-body-sm text-ink-muted">{{
        licenseText(first)
      }}</span>
      <MorePopover
        v-if="more > 0"
        :label="
          t(
            show === 'provider'
              ? 'discovery.collection.table.allProviders'
              : 'discovery.collection.table.allLicenses',
          )
        "
      >
        +{{ more }}
        <template #content>
          <ul class="flex flex-col gap-1">
            <li v-for="entry in entries" :key="entry">{{ entry }}</li>
          </ul>
        </template>
      </MorePopover>
    </div>
    <span
      v-if="second"
      class="text-caption text-ink-muted mt-0.5 block truncate"
    >
      {{ second }}
    </span>
  </div>
</template>
