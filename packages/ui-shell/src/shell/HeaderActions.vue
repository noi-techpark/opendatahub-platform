<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useSession } from '@opendatahub/auth/vue'
import LanguagePicker from './LanguagePicker.vue'
import TourEntryLink from '../tour/TourEntryLink.vue'

defineProps<{
  placement: 'bar' | 'menu'
  signedIn: boolean
  /** Shows "What's new" while the environment has tours. */
  tourEntry?: boolean
  /** The "Send a request" link; the site frame draws its own. */
  requestHref?: string
  /** Where the Console button leads; the button shows only to a signed-in person. */
  consoleHref?: string
  /** Closes the phone menu the actions sit in, where the frame offers it. */
  close?: () => void
}>()

const { t } = useMessages()
const session = useSession()
</script>

<template>
  <LanguagePicker :block="placement === 'menu'" />
  <template v-if="placement === 'bar'">
    <TourEntryLink
      v-if="tourEntry"
      link-class="text-ui font-semibold hover:underline"
      :close="close"
    />
    <a
      v-if="requestHref"
      :href="requestHref"
      class="text-ui font-semibold hover:underline"
      >{{ t('shell.header.sendRequest') }}</a
    >
    <Button v-if="signedIn && consoleHref" :href="consoleHref">
      {{ t('shell.header.console') }}
    </Button>
  </template>
  <template v-else>
    <TourEntryLink
      v-if="tourEntry"
      link-class="min-h-touch text-ui flex items-center font-semibold"
      :close="close"
    />
    <a
      v-if="requestHref"
      :href="requestHref"
      class="min-h-touch text-ui flex items-center font-semibold"
      >{{ t('shell.header.sendRequest') }}</a
    >
    <Button v-if="signedIn && consoleHref" block :href="consoleHref">
      {{ t('shell.header.console') }}
    </Button>
    <Button v-if="signedIn" variant="ghost" block @click="session.signOut()">
      {{ t('common.signOut') }}
    </Button>
  </template>
</template>
