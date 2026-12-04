<script setup lang="ts">
import {
  Breadcrumb,
  Button,
  EmptyState,
  container,
} from 'opendatahub-vue-design'
import {
  isNotFound,
  labelIn,
  langOf,
  subjectsWithFields,
} from '@opendatahub/catalog-ui'
import { useChangelogEntry } from '@opendatahub/catalog-ui/vue'
import {
  ChangelogBody,
  ChangelogEffective,
  ChangelogFieldChanges,
  ChangelogTags,
  ChangelogTime,
} from '@opendatahub/catalog-ui/vue/changelog'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import QueryState from '../components/QueryState.vue'
import EntrySubjects from '../components/changelog/EntrySubjects.vue'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { usePageTitle } from '../composables/use-page-title.ts'

const { t } = useMessages()
const { lang } = useContentLanguage()
const route = useRoute()
const id = computed(() => String(route.params.id))
const query = useChangelogEntry(id)
const entry = computed(() => query.data.value)
const missing = computed(() => isNotFound(query.error.value))
const title = computed(() =>
  entry.value ? labelIn(entry.value.title, lang.value) : undefined,
)
usePageTitle(() => title.value)

const hasFields = computed(
  () => !!entry.value && subjectsWithFields(entry.value.subjects).length > 0,
)
</script>

<template>
  <div :class="[container, 'py-6 sm:py-8']">
    <EmptyState v-if="missing">
      <p class="text-heading font-bold">
        {{ t('discovery.changelog.notFoundTitle') }}
      </p>
      <p>{{ t('discovery.changelog.notFoundBody') }}</p>
      <template #action>
        <Button href="/changelog">{{ t('discovery.changelog.back') }}</Button>
      </template>
    </EmptyState>
    <QueryState
      v-else-if="!entry"
      :loading="query.isPending.value"
      :error="query.error.value"
      @retry="query.refetch()"
    />
    <template v-else>
      <Breadcrumb
        size="sm"
        :label="t('discovery.changelog.breadcrumb')"
        :items="[
          { label: t('changelog.title'), href: '/changelog' },
          { label: title ?? '' },
        ]"
      />
      <div class="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        <header class="flex min-w-0 flex-col gap-3">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
            <ChangelogTags :entry="entry" :lang="lang" />
            <I18nT
              keypath="changelog.entry.published"
              tag="span"
              class="text-body text-ink-muted"
            >
              <template #date>
                <ChangelogTime :value="entry.publishedAt" :lang="lang" />
              </template>
            </I18nT>
          </div>
          <h1
            class="text-title-lg sm:text-display max-w-measure break-words"
            :lang="langOf(entry.title, lang)"
          >
            {{ title }}
          </h1>
          <ChangelogEffective :entry="entry" :lang="lang" />
        </header>

        <aside
          v-if="entry.subjects.length"
          class="flex min-w-0 flex-col gap-5 lg:row-span-2"
        >
          <EntrySubjects :subjects="entry.subjects" :lang="lang" />
        </aside>

        <div class="flex min-w-0 flex-col gap-8">
          <ChangelogBody :entry="entry" :lang="lang" />
          <section v-if="hasFields" class="max-w-form flex flex-col gap-3">
            <h2 class="text-title-md">{{ t('changelog.entry.fields') }}</h2>
            <ChangelogFieldChanges :entry="entry" :lang="lang" />
          </section>
        </div>
      </div>
    </template>
  </div>
</template>
