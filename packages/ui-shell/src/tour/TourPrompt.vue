<script setup lang="ts">
import { Alert, Button, container, useTourPrompt } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useAppTour } from './app-tour.ts'

/** The first-visit offer of the tour: never starts it alone, and stays dismissed on this origin. */
const tour = useAppTour()
const prompt = tour ? useTourPrompt(tour.runner, tour.entry.tour) : undefined
const { t } = useMessages()
</script>

<template>
  <div v-if="prompt?.visible.value" :class="[container, 'pt-4']">
    <Alert :title="t('tour.prompt.title')" data-test="tour-prompt">
      {{ t('tour.prompt.body') }}
      <div class="mt-3 flex flex-wrap gap-3">
        <Button variant="primary" @click="prompt.start()">
          {{ t('tour.prompt.start') }}
        </Button>
        <Button variant="secondary" @click="prompt.dismiss()">
          {{ t('tour.prompt.later') }}
        </Button>
      </div>
    </Alert>
  </div>
</template>
