<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useSession } from '@opendatahub/auth/vue'
import LanguagePicker from './LanguagePicker.vue'

defineProps<{
  placement: 'bar' | 'menu'
  signedIn: boolean
  /** The "Send a request" link; the site frame draws its own. */
  requestHref?: string
}>()

const { t } = useMessages()
const session = useSession()
</script>

<template>
  <LanguagePicker :block="placement === 'menu'" />
  <template v-if="placement === 'bar'">
    <a
      v-if="requestHref"
      :href="requestHref"
      class="text-ui font-semibold hover:underline"
      >{{ t('shell.header.sendRequest') }}</a
    >
  </template>
  <template v-else>
    <a
      v-if="requestHref"
      :href="requestHref"
      class="min-h-touch text-ui flex items-center font-semibold"
      >{{ t('shell.header.sendRequest') }}</a
    >
    <Button v-if="signedIn" variant="ghost" block @click="session.signOut()">
      {{ t('common.signOut') }}
    </Button>
  </template>
</template>
