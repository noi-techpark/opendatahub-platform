<script setup lang="ts">
import { Panel, SmartLink, focusRing } from 'opendatahub-vue-design'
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
</script>

<template>
  <Panel :title="t('discovery.distribution.others')">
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
  </Panel>
</template>
