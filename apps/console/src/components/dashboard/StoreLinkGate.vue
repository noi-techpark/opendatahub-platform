<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import type { AddFlow } from '../../composables/use-add-flow.ts'
import type { Dashboard } from '../../composables/use-dashboard.ts'
import { useStoreRequest } from '../../composables/use-store-request.ts'
import { panelClass } from '../../ui/classes.ts'
import ErrorNotice from '../ErrorNotice.vue'
import SignInPrompt from './SignInPrompt.vue'
import StoreConfirm from './StoreConfirm.vue'
import StoreRefused from './StoreRefused.vue'

const props = defineProps<{
  flow: AddFlow
  dash: Dashboard
  signedIn: boolean
}>()

const emit = defineEmits<{
  /** The confirmed widget is in the draft, with this id. */
  added: [id: string]
}>()

const { t } = useMessages()
const request = useStoreRequest(props.flow, props.dash, () => props.signedIn)
const settings = request.settings
const state = request.state

function continueStore() {
  const id = request.accept()
  if (id) emit('added', id)
}
</script>

<!-- An "Add to console" link of the webcomponent store, answered in front of the dashboard (docs/adr/0001). -->
<template>
  <StoreRefused
    v-if="state.name === 'refused'"
    reason="deployment"
    @dashboard="request.leave()"
  />
  <StoreRefused
    v-else-if="state.name === 'opted-out'"
    reason="account"
    :link="state.link"
    @dashboard="request.leave()"
  />
  <ErrorNotice
    v-else-if="state.name === 'unreadable'"
    :message="t('dashboard.store.optIn.unreadable')"
    @retry="request.retry"
  />
  <SignInPrompt
    v-else-if="state.name === 'signed-out'"
    :title="t('dashboard.store.signedOut.title')"
    :sign-in-label="t('dashboard.store.signedOut.signIn')"
    can-sign-in
  >
    <p :class="[panelClass, 'text-body']" data-testid="store-signed-out">
      {{ t('dashboard.store.signedOut.body') }}
    </p>
  </SignInPrompt>
  <template v-else>
    <slot />
    <StoreConfirm
      v-if="settings"
      :state="state"
      :settings="settings"
      :ready="dash.status === 'ready'"
      @continue="continueStore"
      @cancel="request.leave()"
    />
  </template>
</template>
