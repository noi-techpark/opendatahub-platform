<script setup lang="ts">
import { ExternalLink } from '@lucide/vue'
import {
  Button,
  CardButton,
  ChoiceChipGroup,
  EmptyState,
  SearchBar,
  SmartLink,
  Tag,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { mailtoHref } from '@opendatahub/ui-shell'
import { computed, ref } from 'vue'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'
import { useAppContext } from '../../context.ts'
import { offeredTo } from '../../dashboard/manifests.ts'
import { categories } from '../../dashboard/types.ts'
import type { WidgetManifest } from '../../dashboard/types.ts'
import { linkClass } from '../../ui/classes.ts'

defineProps<{
  /** The dashboard is at the widget limit. */
  full: boolean
  /** The webcomponent store's site, while store widgets run for this person (`useStoreGate`). */
  browseUrl?: string
}>()

const emit = defineEmits<{
  choose: [manifest: WidgetManifest]
}>()

const { t } = useMessages()
const { config } = useAppContext()
const text = useManifestText()
const environment = useWidgetEnvironment()

const query = ref('')
const category = ref<string | undefined>('all')

// Curated widgets only: the store's components are never listed here (docs/adr/0001).
const available = computed(() =>
  offeredTo(environment.holder.value).sort(
    (a, b) => categories.indexOf(a.category) - categories.indexOf(b.category),
  ),
)
const shownCategories = computed(() =>
  categories.filter((name) =>
    available.value.some((manifest) => manifest.category === name),
  ),
)
const matches = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return available.value.filter(
    (manifest) =>
      (category.value === 'all' || manifest.category === category.value) &&
      (!needle ||
        `${text.title(manifest)} ${text.description(manifest)} ${text.category(manifest.category)}`
          .toLowerCase()
          .includes(needle)),
  )
})
const size = (manifest: WidgetManifest) =>
  `${manifest.defaultSize.w} × ${manifest.defaultSize.h}`
const roleTag = (manifest: WidgetManifest) =>
  t('dashboard.catalogue.roleTag', { role: manifest.requiredRole ?? '' })
const requestHref = computed(() =>
  mailtoHref(config.helpEmail, t('dashboard.catalogue.roleLink')),
)

function clear() {
  query.value = ''
  category.value = 'all'
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-body text-ink-muted">{{ t('dashboard.rail.intro') }}</p>
    <SearchBar
      v-model:query="query"
      :placeholder="t('dashboard.catalogue.search')"
      :input-label="t('dashboard.catalogue.search')"
      :submit-label="t('dashboard.catalogue.searchSubmit')"
    />
    <ChoiceChipGroup
      v-model="category"
      :label="t('dashboard.catalogue.category')"
      :options="[
        { value: 'all', label: t('dashboard.catalogue.all') },
        ...shownCategories.map((name) => ({
          value: name,
          label: text.category(name),
        })),
      ]"
    />
    <p v-if="full" class="text-body-sm text-danger" role="alert">
      {{ t('dashboard.catalogue.full') }}
    </p>
    <ul v-if="matches.length" class="flex flex-col gap-3">
      <li v-for="manifest in matches" :key="manifest.id">
        <CardButton
          :title="text.title(manifest)"
          :description="text.description(manifest)"
          :label="t('dashboard.rail.placeOf', { title: text.title(manifest) })"
          :cue="t('dashboard.rail.place')"
          :disabled="full"
          @select="emit('choose', manifest)"
        >
          <template #meta>
            <Tag tone="success">{{ t('dashboard.rail.curated') }}</Tag>
            <Tag tone="muted">{{ text.category(manifest.category) }}</Tag>
            <Tag v-if="manifest.requiredRole" tone="dark">{{
              roleTag(manifest)
            }}</Tag>
          </template>
          <template #footer>{{
            t('dashboard.catalogue.defaultSize', { size: size(manifest) })
          }}</template>
        </CardButton>
      </li>
    </ul>
    <EmptyState v-else>
      {{ t('dashboard.catalogue.noMatch', { query }) }}
      <template #action>
        <Button variant="ghost" @click="clear">{{
          t('dashboard.catalogue.clear')
        }}</Button>
      </template>
    </EmptyState>
    <p v-if="browseUrl" class="text-body-sm text-ink-muted">
      {{ t('dashboard.rail.browseNote') }}
      <a
        :href="browseUrl"
        target="_blank"
        rel="noopener noreferrer"
        :class="[linkClass, 'inline-flex items-center gap-1 underline']"
        :aria-label="t('dashboard.toolbar.browseLabel')"
        >{{ t('dashboard.toolbar.browse') }}
        <ExternalLink class="size-3.5" aria-hidden="true"
      /></a>
    </p>
    <p class="text-body-sm text-ink-muted">
      {{ t('dashboard.catalogue.roleNote') }}
      <SmartLink :href="requestHref" :class="[linkClass, 'underline']">{{
        t('dashboard.catalogue.roleLink')
      }}</SmartLink>
    </p>
  </div>
</template>
