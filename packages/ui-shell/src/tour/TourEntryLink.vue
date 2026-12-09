<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { useAppTour, type AppTour } from './app-tour.ts'

/** "What's new": starts the tour here, or links to the app where it starts. */
const props = defineProps<{
  linkClass: string | string[]
  /** Closes the phone menu or drawer the entry sits in, so the tour is not shown inside it. */
  close?: () => void
}>()

const tour = useAppTour()
const { t } = useMessages()

function start(tour: AppTour) {
  props.close?.()
  tour.runner.start(tour.entry.tour, tour.entry.step)
}
</script>

<template>
  <template v-if="tour">
    <a
      v-if="tour.entryHref()"
      :href="tour.entryHref()"
      :class="linkClass"
      data-test="tour-entry"
      @click="close?.()"
      >{{ t('tour.entry') }}</a
    >
    <button
      v-else
      type="button"
      :class="linkClass"
      data-test="tour-entry"
      @click="start(tour)"
    >
      {{ t('tour.entry') }}
    </button>
  </template>
</template>
