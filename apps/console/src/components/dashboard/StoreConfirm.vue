<script setup lang="ts">
import { Puzzle } from '@lucide/vue'
import { Alert, Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import type { MessageKey } from '@opendatahub/i18n'
import { computed, nextTick, ref, watch } from 'vue'
import { useStoreConsequence } from '../../composables/use-store-consequence.ts'
import type { StoreRequestState } from '../../composables/use-store-request.ts'
import type { StoreWidgets } from '@opendatahub/config'
import {
  describeOptions,
  optionsFromLink,
} from '../../dashboard/store-options.ts'
import { MAX_WIDGETS } from '../../dashboard/types.ts'
import RiskyTag from './RiskyTag.vue'
import StoreDetails from './StoreDetails.vue'

const props = defineProps<{
  state: StoreRequestState
  settings: StoreWidgets
  /** The dashboard can take the widget now. */
  ready: boolean
}>()

const emit = defineEmits<{
  continue: []
  cancel: []
}>()

const { t } = useMessages()

const open = computed(() =>
  ['invalid', 'loading', 'failed', 'confirm'].includes(props.state.name),
)
const widget = computed(() =>
  props.state.name === 'confirm' ? props.state.widget : undefined,
)
const publisher = computed(() => widget.value?.publisher ?? '')
const consequence = useStoreConsequence(
  () => publisher.value,
  () => props.settings,
)
// What the widget will get: the link's values its option list names, as the form takes them.
const linkOptions = computed(() =>
  props.state.name === 'confirm'
    ? describeOptions(
        optionsFromLink(
          props.state.widget.options,
          props.state.request.options,
        ),
      )
    : [],
)
const refusal = computed(() => {
  if (props.state.name !== 'confirm' || !props.state.refusal) return ''
  return props.state.refusal === 'full'
    ? t('dashboard.store.confirm.full', { max: MAX_WIDGETS })
    : t('dashboard.store.confirm.unavailable')
})
const problem = computed(() => {
  if (props.state.name === 'invalid') {
    return t(`dashboard.store.link.${props.state.failure}` as MessageKey)
  }
  if (props.state.name === 'failed') {
    const failure = t(
      `dashboard.store.failures.${props.state.failure}` as MessageKey,
    )
    return props.state.reason
      ? `${failure} ${t('dashboard.store.blockedReason', { reason: props.state.reason })}`
      : failure
  }
  return ''
})
const title = computed(() =>
  widget.value
    ? t('dashboard.store.confirm.titleNamed', { title: widget.value.ref.title })
    : t('dashboard.store.confirm.title'),
)
const source = computed(() =>
  publisher.value
    ? t('dashboard.rail.source.store', { publisher: publisher.value })
    : t('dashboard.rail.source.storeUnknown'),
)

// Cancel holds the focus, so that Enter is never the way to trust a widget.
const cancel = ref<InstanceType<typeof Button>>()
watch(
  widget,
  async (current) => {
    if (!current) return
    await nextTick()
    requestAnimationFrame(() => (cancel.value?.$el as HTMLElement)?.focus())
  },
  { immediate: true },
)
</script>

<template>
  <Modal
    :open="open"
    :title="title"
    :description="widget ? consequence.text.value : undefined"
    :close-label="t('dashboard.store.confirm.close')"
    size="lg"
    @update:open="(value) => !value && emit('cancel')"
  >
    <p v-if="state.name === 'loading'" role="status" class="text-body">
      {{ t('dashboard.store.confirm.loading') }}
    </p>
    <Alert
      v-else-if="problem"
      tone="danger"
      :title="t('dashboard.store.confirm.failedTitle')"
    >
      {{ problem }}
    </Alert>
    <div
      v-else-if="widget"
      class="flex flex-col gap-4"
      data-testid="store-confirm"
    >
      <p class="text-body-sm text-ink-muted flex flex-wrap items-center gap-2">
        <Puzzle class="size-5" aria-hidden="true" />
        <RiskyTag />
        <span>{{ source }}</span>
      </p>
      <p
        :class="[
          'text-body',
          publisher
            ? ''
            : 'rounded-control border-danger bg-danger/10 border p-3 font-bold',
        ]"
        data-testid="store-trust"
        :data-named="publisher ? 'true' : 'false'"
      >
        {{
          publisher
            ? t('dashboard.store.confirm.trustLine', { publisher })
            : t('dashboard.store.confirm.trustLineUnknown')
        }}
      </p>
      <Alert
        v-if="refusal"
        tone="danger"
        :title="t('dashboard.store.confirm.refusedTitle')"
        data-testid="store-confirm-refusal"
      >
        {{ refusal }}
      </Alert>
      <StoreDetails
        :widget="widget"
        :settings="settings"
        :options="linkOptions"
      />
    </div>
    <template #footer>
      <Button ref="cancel" variant="ghost" @click="emit('cancel')">{{
        t('dashboard.store.confirm.cancel')
      }}</Button>
      <Button
        v-if="widget"
        :disabled="!ready || !!refusal"
        @click="emit('continue')"
      >
        {{
          publisher
            ? t('dashboard.store.confirm.continue')
            : t('dashboard.store.confirm.continueUnknown')
        }}
      </Button>
    </template>
  </Modal>
</template>
