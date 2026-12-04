<script setup lang="ts">
import { groupByMonth, type ChangelogEntry } from '@opendatahub/catalog-ui'
import { ChangelogRow } from '@opendatahub/catalog-ui/vue/changelog'
import type { Locale } from '@opendatahub/i18n'
import { computed } from 'vue'

const props = defineProps<{ entries: ChangelogEntry[]; lang: Locale }>()

const months = computed(() => groupByMonth(props.entries, props.lang))
</script>

<template>
  <div class="max-w-form flex flex-col gap-5">
    <section v-for="month in months" :key="month.key">
      <h2 class="text-body text-ink-muted border-line border-b pb-1 font-bold">
        {{ month.label }}
      </h2>
      <ol class="divide-line divide-y">
        <li v-for="entry in month.entries" :key="entry.id">
          <ChangelogRow :entry="entry" :lang="lang" />
        </li>
      </ol>
    </section>
  </div>
</template>
