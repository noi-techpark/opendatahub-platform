<script setup lang="ts">
import { Search } from '@lucide/vue'
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import {
  Checkbox,
  HelpPopover,
  SchemaTable,
  TextInput,
  type SchemaField,
  type SchemaTableLabels,
} from 'opendatahub-vue-design'
import {
  schemaFacts,
  schemaRows,
  schemaView,
  usesWildcards,
  type DistributionSchema,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { distributionUrl } from '../../views/distribution.url.ts'

const props = defineProps<{ schema: DistributionSchema }>()

const { t, template } = useMessages()
const { number, lang } = useContentLanguage()
const router = useRouter()
const route = useRoute()
const url = useUrlState(distributionUrl, { router })
const query = url.model('q')

const rows = computed(() => schemaRows(props.schema.fields))
const facts = computed(() => schemaFacts(rows.value))
const wildcards = computed(() => usesWildcards(rows.value))

const hideEmpty = computed({
  get: () => url.state.value.empty === 'hide',
  set: (on: boolean) => url.set({ empty: on ? 'hide' : undefined }),
})
const hideDeprecated = computed({
  get: () => url.state.value.deprecated === 'hide',
  set: (on: boolean) => url.set({ deprecated: on ? 'hide' : undefined }),
})

const open = computed({
  get: () => url.state.value.field || undefined,
  set: (id: string | undefined) => url.set({ field: id ?? '' }),
})
// A link scrolls to its field once; opening another by hand does not move the page.
const linked = url.state.value.field || undefined

const view = computed(() =>
  schemaView(rows.value, {
    query: query.value,
    hideEmpty: hideEmpty.value,
    hideDeprecated: hideDeprecated.value,
    field: open.value,
  }),
)

const fields = computed<SchemaField[]>(() =>
  view.value.rows.map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    nullPercent: row.nullPercent,
    distinct: row.distinct,
    topValues: row.topValues,
    ...(row.description ? { description: row.description } : {}),
    ...(row.group ? { group: row.group } : {}),
    ...(row.parent ? { parent: row.parent } : {}),
    ...(row.deprecated ? { deprecated: true } : {}),
  })),
)

// The link that Copy link copies is this page with the field open and the filters as they are.
function linkFor(id: string) {
  const { href } = router.resolve({
    path: route.path,
    query: { ...route.query, field: id },
  })
  return new URL(href, window.location.origin).href
}

// The table fills `{path}`, `{count}` and the like in itself, so the messages go in as written.
const labels = computed<SchemaTableLabels>(() => ({
  field: template('discovery.distribution.schema.labels.field'),
  type: template('discovery.distribution.schema.labels.type'),
  filled: template('discovery.distribution.schema.labels.filled'),
  description: template('discovery.distribution.schema.labels.description'),
  noData: template('discovery.distribution.schema.labels.noData'),
  deprecated: template('discovery.distribution.schema.labels.deprecated'),
  details: template('discovery.distribution.schema.labels.details'),
  hideDetails: template('discovery.distribution.schema.labels.hideDetails'),
  detailsFor: template('discovery.distribution.schema.labels.detailsFor'),
  copyPath: template('discovery.distribution.schema.labels.copyPath'),
  copyLink: template('discovery.distribution.schema.labels.copyLink'),
  copied: template('discovery.distribution.schema.labels.copied'),
  copyFailed: template('discovery.distribution.schema.labels.copyFailed'),
  distinctOne: template('discovery.distribution.schema.labels.distinctOne'),
  distinctOther: template('discovery.distribution.schema.labels.distinctOther'),
  topValues: template('discovery.distribution.schema.labels.topValues'),
  topValuesKept: template('discovery.distribution.schema.labels.topValuesKept'),
  showAllValues: template('discovery.distribution.schema.labels.showAllValues'),
  showFewerValues: template(
    'discovery.distribution.schema.labels.showFewerValues',
  ),
}))

const records = computed(() => number(props.schema.recordCount))

const summary = computed(() => {
  if (query.value.trim()) {
    return t('discovery.distribution.schema.summaryMatching', {
      count: number(view.value.matches),
      records: records.value,
    })
  }
  return t(
    facts.value.deprecated
      ? 'discovery.distribution.schema.summaryDeprecated'
      : 'discovery.distribution.schema.summary',
    {
      fields: number(facts.value.fields),
      withData: number(facts.value.withData),
      deprecated: number(facts.value.deprecated),
      records: records.value,
    },
  )
})

const showFilters = computed(
  () =>
    facts.value.empty > 0 ||
    facts.value.deprecated > 0 ||
    hideEmpty.value ||
    hideDeprecated.value,
)

function showHidden() {
  url.set({ empty: undefined, deprecated: undefined })
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <h2 class="sr-only">{{ t('discovery.distribution.schema.title') }}</h2>
    <TextInput
      v-model="query"
      :label="t('discovery.distribution.schema.search')"
      hide-label
      size="lg"
      :placeholder="t('discovery.distribution.schema.searchPlaceholder')"
    >
      <template #leading><Search /></template>
    </TextInput>
    <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
      <p class="text-body-sm text-ink-muted mr-auto" aria-live="polite">
        {{ summary }}
      </p>
      <template v-if="showFilters">
        <Checkbox
          v-if="facts.empty || hideEmpty"
          v-model="hideEmpty"
          :label="
            t(
              facts.empty === 1
                ? 'discovery.distribution.schema.hideEmptyOne'
                : 'discovery.distribution.schema.hideEmpty',
              { count: number(facts.empty) },
            )
          "
        />
        <Checkbox
          v-if="facts.deprecated || hideDeprecated"
          v-model="hideDeprecated"
          :label="
            t(
              facts.deprecated === 1
                ? 'discovery.distribution.schema.hideDeprecatedOne'
                : 'discovery.distribution.schema.hideDeprecated',
              { count: number(facts.deprecated) },
            )
          "
        />
      </template>
    </div>
    <p
      v-if="view.hiddenMatches"
      class="text-body-sm text-ink-muted"
      role="status"
    >
      {{
        t(
          view.hiddenMatches === 1
            ? 'discovery.distribution.schema.hiddenMatchesOne'
            : 'discovery.distribution.schema.hiddenMatches',
          { count: number(view.hiddenMatches) },
        )
      }}
      <button
        type="button"
        class="text-ink font-bold underline underline-offset-2"
        @click="showHidden"
      >
        {{ t('discovery.distribution.schema.showHidden') }}
      </button>
    </p>
    <SchemaTable
      v-if="fields.length"
      v-model:open="open"
      :fields="fields"
      :labels="labels"
      :locale="lang"
      :highlight="query"
      :link-for="linkFor"
      :scroll-to="linked"
      :caption="t('discovery.distribution.schema.caption')"
    >
      <template v-if="wildcards" #field-help>
        <HelpPopover :label="t('discovery.distribution.schema.help')">
          {{ t('discovery.distribution.schema.notation') }}
        </HelpPopover>
      </template>
    </SchemaTable>
    <p v-else class="text-body text-ink-muted">
      {{ t('discovery.distribution.schema.none', { query }) }}
    </p>
  </div>
</template>
