<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { SmartLink, focusRing } from 'opendatahub-vue-design'
import { computed } from 'vue'
import { labelIn, langOf } from '../../core/text.ts'
import type { ShownEntry } from '../../core/changelog/index.ts'
import ChangelogBody from './ChangelogBody.vue'
import ChangelogDetails from './ChangelogDetails.vue'
import ChangelogEffective from './ChangelogEffective.vue'
import ChangelogFieldChanges from './ChangelogFieldChanges.vue'
import ChangelogTags from './ChangelogTags.vue'
import ChangelogTime from './ChangelogTime.vue'
import { useChangelogLinks } from './links.ts'
import { useChangelogText } from './text.ts'

/** One entry of a short feed: tags and date, the title, and when it takes effect. */
const props = defineProps<{
  entry: ShownEntry
  lang: Locale
  /** The details unfold in place, for a feed outside discovery. */
  expandable?: boolean
  open?: boolean
}>()

const text = useChangelogText(() => props.lang)
const links = useChangelogLinks()
const href = computed(() => links.entry(props.entry.id))
</script>

<template>
  <div class="flex flex-col gap-0.5 py-2">
    <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
      <ChangelogTags :entry="entry" :lang="lang" breaking-only />
      <ChangelogTime
        class="text-body-sm text-ink-muted"
        :value="entry.publishedAt"
        :lang="lang"
      />
    </div>
    <SmartLink
      :href="href"
      :lang="langOf(entry.title, lang)"
      :class="['text-body w-fit font-semibold hover:underline', focusRing]"
    >
      {{ labelIn(entry.title, lang) }}
    </SmartLink>
    <ChangelogDetails
      v-if="expandable"
      :label="text.entry.details"
      :open="open"
    >
      <template #summary>
        <ChangelogEffective :entry="entry" :lang="lang" inline />
      </template>
      <ChangelogBody :entry="entry" :lang="lang" />
      <ChangelogFieldChanges :entry="entry" :lang="lang" />
      <SmartLink
        :href="href"
        class="text-body text-accent w-fit font-semibold underline"
      >
        {{ text.entry.open }}
      </SmartLink>
    </ChangelogDetails>
    <ChangelogEffective
      v-else
      class="text-body-sm"
      :entry="entry"
      :lang="lang"
      inline
    />
  </div>
</template>
