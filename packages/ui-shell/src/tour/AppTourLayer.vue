<script setup lang="ts">
import { TourLayer, type TourLabels } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useAppTour } from './app-tour.ts'

const tour = useAppTour()
const { t, template } = useMessages()

const labels = computed<TourLabels>(() => ({
  next: t('tour.chrome.next'),
  back: t('tour.chrome.back'),
  done: t('tour.chrome.done'),
  skipStep: t('tour.chrome.skipStep'),
  continueTour: t('tour.chrome.continueTour'),
  nextHint: template('tour.chrome.nextHint'),
  close: t('tour.chrome.close'),
  skipPart: t('tour.chrome.skipPart'),
  stepCount: template('tour.chrome.stepCount'),
  partCount: template('tour.chrome.partCount'),
  continuePrompt: t('tour.chrome.continuePrompt'),
  continue: t('tour.chrome.continue'),
  decline: t('tour.chrome.decline'),
  lost: t('tour.chrome.lost'),
  goThere: t('tour.chrome.goThere'),
  guardTitle: t('tour.chrome.guardTitle'),
  guardBody: t('tour.chrome.guardBody'),
  stayInTour: t('tour.chrome.stayInTour'),
  leaveAndGo: t('tour.chrome.leaveAndGo'),
  backToTour: t('tour.chrome.backToTour'),
  leaveTour: t('tour.chrome.leaveTour'),
}))
</script>

<template>
  <TourLayer v-if="tour" :runner="tour.runner" :labels="labels" />
</template>
