<script setup lang="ts">
import { Panel, SmartLink } from 'opendatahub-vue-design'
import {
  subjectKey,
  subjectName,
  type ChangelogSubject,
} from '@opendatahub/catalog-ui'
import {
  subjectIcons,
  useChangelogLinks,
} from '@opendatahub/catalog-ui/vue/changelog'
import type { Locale } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{ subjects: ChangelogSubject[]; lang: Locale }>()

const { t } = useMessages()
const links = useChangelogLinks()
</script>

<template>
  <Panel :title="t('changelog.entry.affects')" :heading-level="2">
    <ul class="flex flex-col gap-3">
      <li
        v-for="subject in subjects"
        :key="`${subjectKey(subject)} ${subject.operation ?? ''}`"
        class="flex items-start gap-2"
      >
        <component
          :is="subjectIcons[subject.type]"
          class="text-ink-muted mt-0.5 size-4 shrink-0"
          aria-hidden="true"
        />
        <span class="flex min-w-0 flex-col">
          <SmartLink
            v-if="links.subject(subject)"
            :href="links.subject(subject)!"
            class="text-ui break-words font-semibold underline"
          >
            {{ subjectName(subject, lang) }}
          </SmartLink>
          <span v-else class="text-ui break-words font-semibold">
            {{ subjectName(subject, lang) }}
          </span>
          <span class="text-body-sm text-ink-muted">
            {{ t(`changelog.subjectTypes.${subject.type}`) }}
            <template v-if="!subject.name">
              · {{ t('discovery.changelog.noLongerRegistered') }}</template
            >
            <template v-if="subject.operation">
              · <code class="font-mono">{{ subject.operation }}</code></template
            >
          </span>
        </span>
      </li>
    </ul>
  </Panel>
</template>
