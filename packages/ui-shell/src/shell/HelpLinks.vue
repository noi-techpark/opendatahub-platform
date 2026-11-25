<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { mailtoHref } from '../mailto.ts'

const props = defineProps<{ docsUrl: string; helpEmail: string }>()

const { t } = useMessages()
const requestHref = computed(() =>
  mailtoHref(props.helpEmail, t('shell.header.requestSubject')),
)
</script>

<template>
  <a :href="docsUrl" class="text-body text-ink-muted block hover:underline">{{
    t('shell.help.documentation')
  }}</a>
  <a
    :href="requestHref"
    class="text-body mt-2 block font-bold hover:underline"
    >{{ t('shell.header.sendRequest') }}</a
  >
  <a
    :href="`mailto:${helpEmail}`"
    class="text-body text-ink-muted mt-2 block hover:underline"
    >{{ helpEmail }}</a
  >
</template>
