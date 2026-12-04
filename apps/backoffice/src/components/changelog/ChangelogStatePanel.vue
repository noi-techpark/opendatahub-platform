<script setup lang="ts">
import { ChangelogTime } from '@opendatahub/catalog-ui/vue/changelog'
import { I18nT, useLocale, useMessages } from '@opendatahub/i18n/vue'
import type { ChangelogState } from '../../api/types.ts'
import ChangelogStateTag from './ChangelogStateTag.vue'

defineProps<{
  /** The state the catalog derived for the stored entry; absent for an entry not saved yet. */
  stored?: ChangelogState
  /** The state the draft would have now, by this computer's clock: a hint, never the record. */
  draft: ChangelogState
  publishedAt: string
  dirty: boolean
}>()

const { t } = useMessages()
const { current } = useLocale()
const area = 'backoffice.changelog'
</script>

<template>
  <div class="flex flex-col gap-1" data-testid="changelog-state">
    <ChangelogStateTag v-if="stored" :state="stored" strong />
    <p v-else class="text-body font-semibold">{{ t(`${area}.notSaved`) }}</p>
    <p class="text-body-sm text-ink-muted max-w-measure">
      <template v-if="dirty || !stored">{{ t(`${area}.onSave`) }} </template>
      <template v-if="draft === 'draft'">{{
        t(`${area}.stateText.draft`)
      }}</template>
      <I18nT v-else :keypath="`${area}.stateText.${draft}`" tag="span">
        <template #when>
          <ChangelogTime :value="publishedAt" :lang="current" with-time />
        </template>
      </I18nT>
    </p>
  </div>
</template>
