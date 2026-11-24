<script setup lang="ts">
import { Button } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { useSession } from '@opendatahub/auth/vue'
import LanguageSwitch from './LanguageSwitch.vue'

defineProps<{
  placement: 'bar' | 'menu'
  signedIn: boolean
  /** The link to the organisation's site; the site frame draws its own. */
  externalHref?: string
  /** The "Send a request" link; the site frame draws its own. */
  requestHref?: string
}>()

const { t } = useMessages()
const session = useSession()
</script>

<template>
  <LanguageSwitch />
  <template v-if="placement === 'bar'">
    <a
      v-if="externalHref"
      :href="externalHref"
      class="text-ui text-ink-muted hover:text-ink"
      >{{ t('shell.header.external') }}</a
    >
    <a
      v-if="requestHref"
      :href="requestHref"
      class="text-ui font-semibold hover:underline"
      >{{ t('shell.header.sendRequest') }}</a
    >
    <Button v-if="signedIn" variant="ghost" @click="session.signOut()">
      {{ t('common.signOut') }}
    </Button>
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
    <a
      v-if="externalHref"
      :href="externalHref"
      class="min-h-touch text-ui text-ink-muted mt-2 flex items-center"
      >{{ t('shell.header.external') }}</a
    >
  </template>
</template>
