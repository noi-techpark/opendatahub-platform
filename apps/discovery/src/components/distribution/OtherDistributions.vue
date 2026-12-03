<script setup lang="ts">
import {
  Panel,
  SmartLink,
  focusRing,
  useMediaQuery,
} from 'opendatahub-vue-design'
import {
  labelIn,
  langOf,
  type DistributionSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'

defineProps<{ distributions: DistributionSummary[] }>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const labels = useLabels()

// From lg the card sits beside the content and would otherwise grow with the dataset: it scrolls inside
// a fixed height, with shadows at the edges that still have more. Below lg it stacks under the content,
// where the page scrolls anyway and a scroller of its own would only trap a touch.
const wide = useMediaQuery('(min-width: 1024px)')
const scrollShadows =
  'lg:[background:linear-gradient(rgb(var(--color-surface)),rgb(var(--color-surface)))_top/100%_24px_no-repeat_local,linear-gradient(rgb(var(--color-surface)),rgb(var(--color-surface)))_bottom/100%_24px_no-repeat_local,linear-gradient(rgb(0_0_0/0.16),transparent)_top/100%_12px_no-repeat_scroll,linear-gradient(transparent,rgb(0_0_0/0.16))_bottom/100%_12px_no-repeat_scroll]'
</script>

<template>
  <Panel :title="t('discovery.distribution.others')">
    <div
      :role="wide ? 'region' : undefined"
      :aria-label="wide ? t('discovery.distribution.others') : undefined"
      :tabindex="wide ? 0 : undefined"
      :class="[
        'lg:max-h-80 lg:overflow-y-auto lg:overscroll-contain',
        scrollShadows,
        focusRing,
      ]"
    >
      <ul>
        <li
          v-for="other in distributions"
          :key="other.id"
          class="border-line border-t first:border-t-0 first:pt-0"
        >
          <SmartLink
            :href="`/distributions/${encodeURIComponent(other.id)}`"
            :class="['hover:text-ink-muted block py-3.5', focusRing]"
          >
            <span
              class="text-body block font-bold"
              :lang="langOf(other.title, lang)"
            >
              {{ labelIn(other.title, lang) }}
            </span>
            <span class="text-body-sm text-ink-muted mt-0.5 block">
              {{ labels.standard(other.standard.name) }}
            </span>
          </SmartLink>
        </li>
      </ul>
    </div>
  </Panel>
</template>
