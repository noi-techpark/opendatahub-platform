<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { mailtoHref } from '../mailto.ts'
import TourEntryLink from '../tour/TourEntryLink.vue'

const props = defineProps<{ docsUrl: string; helpEmail: string }>()

const { t } = useMessages()
const requestHref = computed(() =>
  mailtoHref(props.helpEmail, t('shell.header.requestSubject')),
)
</script>

<template>
  <div class="flex flex-col gap-1">
    <a :href="docsUrl" class="text-body text-ink-muted hover:underline">{{
      t('shell.help.documentation')
    }}</a>
    <TourEntryLink
      link-class="text-body text-ink-muted text-left hover:underline"
    />
    <a :href="requestHref" class="text-body font-bold hover:underline">{{
      t('shell.header.sendRequest')
    }}</a>
  </div>
</template>
