<script setup lang="ts">
import {
  Button,
  ChoiceChipGroup,
  EmptyState,
  SearchBar,
  SmartLink,
  Tag,
} from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { mailtoHref } from '@opendatahub/ui-shell'
import { computed, ref, shallowRef } from 'vue'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'
import { useAppContext } from '../../context.ts'
import { hasOptions, offeredTo } from '../../dashboard/manifests.ts'
import { starterOptions } from '../../dashboard/starters.ts'
import { categories } from '../../dashboard/types.ts'
import type { WidgetManifest } from '../../dashboard/types.ts'
import { linkClass } from '../../ui/classes.ts'
import WidgetHost from './WidgetHost.vue'

defineProps<{
  /** The dashboard is at the widget limit. */
  full: boolean
}>()

const emit = defineEmits<{
  add: [id: string]
  close: []
}>()

const { t } = useMessages()
const { config } = useAppContext()
const text = useManifestText()
const environment = useWidgetEnvironment()

const query = ref('')
const category = ref<string | undefined>('all')
// Shallow, so the manifest's schema stays a plain object that structuredClone accepts.
const chosen = shallowRef<WidgetManifest>()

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
  <div v-if="chosen" class="flex flex-col gap-4 p-5">
    <button
      type="button"
      class="min-h-touch text-body self-start font-bold underline underline-offset-2"
      @click="chosen = undefined"
    >
      {{ t('dashboard.catalogue.back') }}
    </button>
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-heading">{{ text.title(chosen) }}</h3>
        <Tag tone="muted">{{ text.category(chosen.category) }}</Tag>
        <Tag v-if="chosen.requiredRole" tone="dark">{{ roleTag(chosen) }}</Tag>
      </div>
      <p class="text-body text-ink-muted mt-2">
        {{ text.description(chosen) }}
      </p>
    </div>
    <div
      class="rounded-control border-line h-64 overflow-hidden border"
      :aria-label="t('dashboard.catalogue.preview')"
      role="group"
    >
      <WidgetHost
        :widget="{ type: chosen.id, options: starterOptions(chosen) }"
      />
    </div>
    <dl class="text-body grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      <dt class="text-ink-muted">{{ t('dashboard.catalogue.size') }}</dt>
      <dd>{{ t('dashboard.catalogue.sizeValue', { size: size(chosen) }) }}</dd>
      <dt class="text-ink-muted">{{ t('dashboard.catalogue.options') }}</dt>
      <dd>
        {{
          hasOptions(chosen)
            ? t('dashboard.catalogue.optionsAfter')
            : t('dashboard.catalogue.optionsNone')
        }}
      </dd>
    </dl>
    <p v-if="full" class="text-body-sm text-danger" role="alert">
      {{ t('dashboard.catalogue.full') }}
    </p>
    <div class="flex flex-wrap gap-3">
      <Button :disabled="full" @click="emit('add', chosen.id)">{{
        t('dashboard.catalogue.add')
      }}</Button>
      <Button variant="ghost" @click="emit('close')">{{
        t('dashboard.catalogue.cancel')
      }}</Button>
    </div>
  </div>

  <div v-else class="flex flex-col gap-4 p-5">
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
    <ul v-if="matches.length" class="flex flex-col gap-3">
      <li
        v-for="manifest in matches"
        :key="manifest.id"
        class="rounded-control border-line flex flex-col gap-2 border p-4"
      >
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-body-lg font-bold">{{ text.title(manifest) }}</h3>
          <Tag tone="muted">{{ text.category(manifest.category) }}</Tag>
          <Tag v-if="manifest.requiredRole" tone="dark">{{
            roleTag(manifest)
          }}</Tag>
        </div>
        <p class="text-body text-ink-muted">{{ text.description(manifest) }}</p>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-body-sm text-ink-muted">{{
            t('dashboard.catalogue.defaultSize', { size: size(manifest) })
          }}</span>
          <Button
            size="sm"
            :aria-label="
              t('dashboard.catalogue.previewOf', {
                title: text.title(manifest),
              })
            "
            @click="chosen = manifest"
          >
            {{ t('dashboard.catalogue.previewAdd') }}
          </Button>
        </div>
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
    <p class="text-body-sm text-ink-muted">
      {{ t('dashboard.catalogue.roleNote') }}
      <SmartLink :href="requestHref" :class="[linkClass, 'underline']">{{
        t('dashboard.catalogue.roleLink')
      }}</SmartLink>
    </p>
  </div>
</template>
