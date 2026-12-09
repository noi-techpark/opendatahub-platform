<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { useAppTour } from './app-tour.ts'

/** "What's new": starts the tour here, or links to the app where it starts. */
defineProps<{ linkClass: string | string[] }>()

const tour = useAppTour()
const { t } = useMessages()
</script>

<template>
  <template v-if="tour">
    <a
      v-if="tour.entryHref()"
      :href="tour.entryHref()"
      :class="linkClass"
      data-test="tour-entry"
      >{{ t('tour.entry') }}</a
    >
    <button
      v-else
      type="button"
      :class="linkClass"
      data-test="tour-entry"
      @click="tour.runner.start(tour.entry.tour, tour.entry.step)"
    >
      {{ t('tour.entry') }}
    </button>
  </template>
</template>
