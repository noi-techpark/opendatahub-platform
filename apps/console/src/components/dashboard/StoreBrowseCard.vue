<script setup lang="ts">
import { ExternalLink, Lock, Puzzle } from '@lucide/vue'
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useStoreGate } from '../../composables/use-store-gate.ts'
import { dangerZoneHref } from '../../settings/danger-zone.ts'

const { t } = useMessages()
const gate = useStoreGate()
const state = gate.state
const storeUrl = gate.browseUrl
</script>

<template>
  <section
    v-if="state === 'on' && storeUrl"
    class="rounded-control border-1.5 border-accent bg-success-soft flex flex-col items-start gap-2 p-4"
    aria-labelledby="store-browse-title"
    data-testid="store-browse-card"
    data-state="on"
  >
    <h3 id="store-browse-title" class="text-body font-bold">
      {{ t('dashboard.rail.storeCard.title') }}
    </h3>
    <p class="text-body-sm text-ink-muted">
      {{ t('dashboard.rail.storeCard.body') }}
    </p>
    <Button
      variant="secondary"
      size="sm"
      :href="storeUrl"
      target="_blank"
      rel="noopener noreferrer"
      :aria-label="t('dashboard.toolbar.browseLabel')"
    >
      <template #leading><Puzzle class="size-4" aria-hidden="true" /></template>
      {{ t('dashboard.toolbar.browse') }}
      <template #trailing
        ><ExternalLink class="size-4" aria-hidden="true"
      /></template>
    </Button>
    <p class="text-body-sm text-ink-muted">
      {{ t('dashboard.rail.storeCard.newTab') }}
    </p>
  </section>
  <section
    v-else-if="state === 'opted-out'"
    class="rounded-control border-line-strong bg-surface-muted flex flex-col items-start gap-2 border p-4"
    aria-labelledby="store-browse-title"
    data-testid="store-browse-card"
    data-state="opted-out"
  >
    <h3
      id="store-browse-title"
      class="text-body flex items-center gap-2 font-bold"
    >
      <Lock class="size-4" aria-hidden="true" />
      {{ t('dashboard.rail.storeCard.optInTitle') }}
    </h3>
    <p class="text-body-sm text-ink-muted">
      {{ t('dashboard.rail.storeCard.optInBody') }}
    </p>
    <Button variant="secondary" size="sm" :href="dangerZoneHref()">{{
      t('dashboard.store.optIn.toDangerZone')
    }}</Button>
  </section>
</template>
