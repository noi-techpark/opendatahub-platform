<script setup lang="ts">
import { MorePopover } from 'opendatahub-vue-design'
import {
  licenseOf,
  technicalOf,
  type DatasetProvider,
} from '@opendatahub/catalog-ui'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useLicenseText } from '../../composables/use-license-text.ts'
import ProviderName from '../provider/ProviderName.vue'

const props = defineProps<{
  providers: DatasetProvider[]
  /** The cell shows the first provider, or the first license, with the rest in a popover. */
  show: 'provider' | 'license'
}>()

const { t } = useMessages()
const licenseText = useLicenseText()

const first = computed(() => props.providers[0])
const licenses = computed(() => [
  ...new Set(props.providers.map((entry) => licenseOf(entry))),
])
const more = computed(
  () =>
    (props.show === 'provider'
      ? props.providers.length
      : licenses.value.length) - 1,
)

const providerCount = computed(() =>
  props.show === 'license' && props.providers.length > 1
    ? t('discovery.collection.table.providerCount', {
        count: props.providers.length,
      })
    : '',
)
</script>

<template>
  <span v-if="!first" class="text-ink-muted">—</span>
  <div v-else class="min-w-0 leading-tight">
    <div class="flex min-w-0 items-center gap-1.5">
      <ProviderName
        v-if="show === 'provider'"
        :provider="first.provider"
        class="truncate font-semibold"
      />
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
            <li v-for="(entry, index) in providers" :key="index">
              <template v-if="show === 'provider'">
                <ProviderName :provider="entry.provider" /><span
                  v-if="technicalOf(entry)"
                  >,
                  <I18nT
                    keypath="discovery.collection.table.via"
                    tag="span"
                    scope="global"
                  >
                    <template #name>
                      <ProviderName :provider="technicalOf(entry)" />
                    </template> </I18nT
                ></span>
              </template>
              <template v-else>
                {{ licenseText(entry) }} (<ProviderName
                  :provider="entry.provider"
                />)
              </template>
            </li>
          </ul>
        </template>
      </MorePopover>
    </div>
    <I18nT
      v-if="show === 'provider' && technicalOf(first)"
      keypath="discovery.collection.table.via"
      tag="span"
      scope="global"
      class="text-caption text-ink-muted mt-0.5 block truncate"
    >
      <template #name>
        <ProviderName :provider="technicalOf(first)" />
      </template>
    </I18nT>
    <span
      v-else-if="providerCount"
      class="text-caption text-ink-muted mt-0.5 block truncate"
    >
      {{ providerCount }}
    </span>
  </div>
</template>
