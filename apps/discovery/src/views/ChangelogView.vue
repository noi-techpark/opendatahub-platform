<script setup lang="ts">
import {
  ActiveFilters,
  Button,
  EmptyState,
  FilterLayout,
  containerPadding,
} from 'opendatahub-vue-design'
import { parseSubjectKey, subjectName } from '@opendatahub/catalog-ui'
import { useCatalogClient, useChangelog } from '@opendatahub/catalog-ui/vue'
import { useSubjectRegistry } from '@opendatahub/catalog-ui/vue/changelog'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, watch } from 'vue'
import QueryState from '../components/QueryState.vue'
import ChangelogFacets from '../components/changelog/ChangelogFacets.vue'
import ChangelogMonths from '../components/changelog/ChangelogMonths.vue'
import SubjectFilter from '../components/changelog/SubjectFilter.vue'
import ResultsPagination from '../components/search/ResultsPagination.vue'
import { useChangelogFilters } from '../composables/use-changelog-filters.ts'
import { useContentLanguage } from '../composables/use-content-language.ts'
import { usePageTitle } from '../composables/use-page-title.ts'

const pageSize = 20

const { t } = useMessages()
const { lang, number } = useContentLanguage()
usePageTitle(() => t('changelog.title'))

const url = useChangelogFilters()
const page = computed(() => url.state.value.page)
const changelog = useChangelog(url.filters, page, pageSize)
const list = computed(() => changelog.data.value)
const pages = computed(() => list.value?.totalPages ?? 0)
watch([pages, page], ([count]) => list.value && url.keepWithin(count))

const subjects = useSubjectRegistry(
  useCatalogClient(),
  ['collection', 'provider', 'data-service', 'tool'],
  lang,
)

// A subject's name: from the registry, else from an entry that names it, else its key.
function subjectLabel(key: string) {
  const known = subjects.registry.value.options.find(
    (option) => option.key === key,
  )
  if (known) return known.name
  const parsed = parseSubjectKey(key)
  const named = list.value?.items
    .flatMap((entry) => entry.subjects)
    .find(
      (subject) => subject.type === parsed?.type && subject.id === parsed.id,
    )
  return named ? subjectName(named, lang.value) : key
}

const chips = computed(() => [
  ...url.state.value.subject.map((key) => ({
    id: `subject:${key}`,
    label: subjectLabel(key),
  })),
  ...url.state.value.kind.map((kind) => ({
    id: `kind:${kind}`,
    label: t(`changelog.kinds.${kind}`),
  })),
  ...url.state.value.severity.map((severity) => ({
    id: `severity:${severity}`,
    label: t(`changelog.severities.${severity}`),
  })),
])

function remove(id: string) {
  const [field, ...rest] = id.split(':')
  const value = rest.join(':')
  if (field === 'subject') url.removeSubject(value)
  else url.toggle(field as 'kind' | 'severity', value, false)
}

const total = computed(() => list.value?.total ?? 0)
const countText = computed(() =>
  total.value === 1
    ? t('discovery.changelog.countOne')
    : t('discovery.changelog.count', { count: number(total.value) }),
)
const range = computed(() => {
  const from = (page.value - 1) * pageSize + 1
  return t('discovery.changelog.range', {
    from: number(from),
    to: number(from + (list.value?.items.length ?? 0) - 1),
    total: number(total.value),
  })
})
</script>

<template>
  <section class="border-line border-b">
    <div :class="[containerPadding, 'flex flex-col gap-4 py-5 sm:py-7']">
      <div>
        <h1 class="text-title-lg sm:text-display">
          {{ t('changelog.title') }}
        </h1>
        <p class="text-body-lg text-ink-muted max-w-measure mt-1">
          {{ t('discovery.changelog.intro') }}
        </p>
      </div>
      <SubjectFilter
        :registry="subjects.registry.value"
        :lang="lang"
        @pick="url.addSubject"
      />
      <ActiveFilters
        :filters="chips"
        :heading="t('discovery.changelog.activeFilters')"
        :clear-label="t('discovery.changelog.clearAll')"
        :remove-label="t('discovery.changelog.removeFilter')"
        @remove="remove"
        @clear="url.clear"
      />
    </div>
  </section>

  <FilterLayout
    :filter-count="chips.length"
    :filters-label="t('discovery.changelog.filters')"
    :apply-label="t('discovery.changelog.showResults')"
    :close-label="t('discovery.changelog.close')"
  >
    <template #filters>
      <ChangelogFacets
        :kinds="url.state.value.kind"
        :severities="url.state.value.severity"
        :facets="list?.facets"
        @toggle="url.toggle"
      />
    </template>

    <div :class="[containerPadding, 'flex min-w-0 flex-1 flex-col gap-2 py-6']">
      <QueryState
        v-if="!list"
        :loading="changelog.isPending.value"
        :error="changelog.error.value"
        @retry="changelog.refetch()"
      />
      <template v-else>
        <div
          class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2"
        >
          <p class="text-ui text-ink-muted" aria-live="polite">
            <strong class="text-ink">{{ countText }}</strong>
            <template v-if="pages > 1">
              ·
              {{ t('discovery.changelog.pageOf', { page, pages }) }}</template
            >
          </p>
          <ResultsPagination
            v-if="pages > 1"
            :page="page"
            :page-count="pages"
            position="top"
            @update:page="url.setPage"
          />
        </div>
        <EmptyState v-if="!list.items.length">
          {{ t('discovery.changelog.empty') }}
          <template v-if="chips.length" #action>
            <Button @click="url.clear">{{
              t('discovery.changelog.clearFilters')
            }}</Button>
          </template>
        </EmptyState>
        <ChangelogMonths v-else :entries="list.items" :lang="lang" />
        <ResultsPagination
          v-if="pages > 1"
          :page="page"
          :page-count="pages"
          position="bottom"
          @update:page="url.setPage"
        >
          {{ range }}
        </ResultsPagination>
      </template>
    </div>
  </FilterLayout>
</template>
