<script setup lang="ts">
import { Sparkles, X } from '@lucide/vue'
import {
  Button,
  IconButton,
  container,
  useTourPrompt,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useId } from 'vue'
import { useAppTour } from './app-tour.ts'

/**
 * The first-visit offer of the tour, a one-line strip under the header: it never starts the tour
 * alone, and "Not now" keeps it dismissed on this origin. The design system has no compact banner,
 * so the strip lives here until it does.
 */
const tour = useAppTour()
const prompt = tour ? useTourPrompt(tour.runner, tour.entry.tour) : undefined
const { t } = useMessages()
const textId = useId()

function start() {
  prompt?.dismiss()
  void tour?.start()
}
</script>

<template>
  <section
    v-if="prompt?.visible.value"
    :aria-labelledby="textId"
    data-test="tour-prompt"
    class="border-warning bg-warning-soft border-b"
  >
    <div
      :class="[
        container,
        'flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-1.5',
      ]"
    >
      <span class="flex min-w-0 flex-1 basis-56 items-center gap-2">
        <Sparkles class="text-warning size-4 shrink-0" aria-hidden="true" />
        <span :id="textId" class="text-body-sm">{{
          t('tour.prompt.text')
        }}</span>
      </span>
      <span class="ml-auto flex items-center gap-1">
        <Button size="sm" variant="primary" @click="start()">
          {{ t('tour.prompt.start') }}
        </Button>
        <IconButton :label="t('tour.prompt.later')" @click="prompt.dismiss()">
          <X class="size-4" aria-hidden="true" />
        </IconButton>
      </span>
    </div>
  </section>
</template>
