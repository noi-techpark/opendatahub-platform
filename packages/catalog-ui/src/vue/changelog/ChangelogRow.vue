<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { Accordion, SmartLink, focusRing } from 'opendatahub-vue-design'
import { computed, ref, watch } from 'vue'
import { labelIn, langOf } from '../../core/text.ts'
import {
  effectiveOf,
  subjectsWithFields,
  type ShownEntry,
} from '../../core/changelog/index.ts'
import ChangelogBody from './ChangelogBody.vue'
import ChangelogEffective from './ChangelogEffective.vue'
import ChangelogFieldChanges from './ChangelogFieldChanges.vue'
import ChangelogSubjectLinks from './ChangelogSubjectLinks.vue'
import ChangelogSubjectNames from './ChangelogSubjectNames.vue'
import ChangelogTags from './ChangelogTags.vue'
import ChangelogTime from './ChangelogTime.vue'
import { useChangelogLinks } from './links.ts'
import { useChangelogText } from './text.ts'

/**
 * One dense row of the changelog: tags, title and date on one line, then the subjects and when it takes
 * effect, then the toggle of its details.
 */
const props = defineProps<{
  entry: ShownEntry
  lang: Locale
  /** Starts with the details shown, as the backoffice's preview does. */
  open?: boolean
  /** The heading level of the title within the page. */
  headingLevel?: 2 | 3 | 4
}>()

const text = useChangelogText(() => props.lang)
const links = useChangelogLinks()
const href = computed(() => links.entry(props.entry.id))
const heading = computed(() => `h${props.headingLevel ?? 3}`)
const hasEffective = computed(() => !!effectiveOf(props.entry, new Date()))
const details = ref<string>()
watch(
  () => props.open,
  (open) => (details.value = open ? 'details' : undefined),
  { immediate: true },
)
const hasFields = computed(
  () => subjectsWithFields(props.entry.subjects).length > 0,
)
</script>

<template>
  <article class="flex flex-col gap-1 py-2.5">
    <div class="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-2">
      <span class="flex shrink-0 items-center gap-2">
        <ChangelogTags :entry="entry" :lang="lang" breaking-only />
        <ChangelogTime
          class="text-body-sm text-ink-muted sm:hidden"
          :value="entry.publishedAt"
          :lang="lang"
        />
      </span>
      <component
        :is="heading"
        class="text-ui min-w-0 flex-1 font-semibold"
        :lang="langOf(entry.title, lang)"
      >
        <SmartLink :href="href" :class="['hover:underline', focusRing]">{{
          labelIn(entry.title, lang)
        }}</SmartLink>
      </component>
      <ChangelogTime
        class="text-body-sm text-ink-muted hidden shrink-0 sm:inline"
        :value="entry.publishedAt"
        :lang="lang"
      />
    </div>
    <p
      v-if="entry.subjects.length || hasEffective"
      class="text-body-sm flex flex-wrap items-center gap-x-1"
    >
      <ChangelogSubjectNames
        class="text-ink-muted"
        :entry="entry"
        :lang="lang"
      />
      <template v-if="hasEffective">
        <span
          v-if="entry.subjects.length"
          class="text-ink-muted"
          aria-hidden="true"
          >·</span
        >
        <ChangelogEffective :entry="entry" :lang="lang" inline />
      </template>
    </p>
    <Accordion
      v-model="details"
      variant="inline"
      :items="[{ value: 'details', label: text.entry.details }]"
    >
      <template #details>
        <div class="max-w-measure flex flex-col gap-3 pb-1">
          <ChangelogBody :entry="entry" :lang="lang" />
          <ChangelogSubjectLinks :entry="entry" :lang="lang" />
          <section v-if="hasFields" class="flex flex-col gap-2">
            <p class="text-body font-bold">{{ text.entry.fields }}</p>
            <ChangelogFieldChanges :entry="entry" :lang="lang" />
          </section>
          <SmartLink
            :href="href"
            class="text-body text-accent w-fit font-semibold underline"
          >
            {{ text.entry.open }}
          </SmartLink>
        </div>
      </template>
    </Accordion>
  </article>
</template>
