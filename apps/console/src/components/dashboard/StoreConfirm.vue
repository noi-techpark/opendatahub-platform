<script setup lang="ts">
import { Check, ChevronRight } from '@lucide/vue'
import { Alert, Button, Checkbox, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import type { MessageKey } from '@opendatahub/i18n'
import { computed, ref, watch } from 'vue'
import type { StoreRequestState } from '../../composables/use-store-request.ts'
import { storeFrameUrl } from '@opendatahub/config'
import type { StoreWidgets } from '@opendatahub/config'
import { optionsFromLink } from '../../dashboard/store-options.ts'
import { MAX_WIDGETS } from '../../dashboard/types.ts'
import RiskyTag from './RiskyTag.vue'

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
const trusted = ref(false)

const open = computed(() =>
  ['invalid', 'loading', 'failed', 'confirm'].includes(props.state.name),
)
const widget = computed(() =>
  props.state.name === 'confirm' ? props.state.widget : undefined,
)
watch(widget, () => (trusted.value = false))

const host = computed(() =>
  widget.value
    ? new URL(storeFrameUrl(props.settings.hostUrl, widget.value.ref.id)).host
    : '',
)
// What the widget will get: the link's values its option list names, as the form takes them.
const linkOptions = computed(() =>
  props.state.name === 'confirm'
    ? Object.entries(
        optionsFromLink(
          props.state.widget.options,
          props.state.request.options,
        ),
      ).map(([key, value]) => [
        key,
        Array.isArray(value) ? value.join(', ') : String(value),
      ])
    : [],
)
const refusal = computed(() => {
  if (props.state.name !== 'confirm' || !props.state.refusal) return ''
  return props.state.refusal === 'full'
    ? t('dashboard.store.confirm.full', { max: MAX_WIDGETS })
    : t('dashboard.store.confirm.unavailable')
})
const trust = computed(() => {
  const current = widget.value
  if (!current) return ''
  return current.publisher
    ? t('dashboard.store.confirm.trust', {
        publisher: current.publisher,
        version: current.ref.version,
      })
    : t('dashboard.store.confirm.trustUnknown', {
        version: current.ref.version,
      })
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
const code =
  'text-body-sm bg-surface-sunken rounded-control block break-all p-2 font-mono'
</script>

<template>
  <Modal
    :open="open"
    :title="t('dashboard.store.confirm.title')"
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
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-heading">{{ widget.ref.title }}</h3>
        <RiskyTag />
        <span class="text-body-sm text-ink-muted">
          {{
            t('dashboard.store.confirm.version', {
              version: widget.ref.version,
            })
          }}
          <template v-if="widget.publisher"> · {{ widget.publisher }}</template>
        </span>
      </div>
      <Alert tone="warning" :title="t('dashboard.risky.label')">
        {{
          settings.isolation === 'dom'
            ? t('dashboard.risky.whyDom')
            : t('dashboard.risky.why')
        }}
      </Alert>
      <dl
        class="text-body grid gap-x-6 gap-y-3 sm:grid-cols-[10rem_minmax(0,1fr)]"
      >
        <dt class="font-semibold">
          {{ t('dashboard.store.confirm.scriptSource') }}
        </dt>
        <dd class="flex flex-col gap-1">
          <code
            v-for="script in widget.scripts"
            :key="script.url"
            :class="code"
            >{{ script.url }}</code
          >
          <span class="text-body-sm text-success flex items-center gap-1">
            <Check class="size-4" aria-hidden="true" />
            {{ t('dashboard.store.confirm.onAllowlist') }}
          </span>
        </dd>
        <dt class="font-semibold">
          {{ t('dashboard.store.confirm.integrity') }}
        </dt>
        <dd class="flex flex-col gap-1">
          <code
            v-for="script in widget.scripts"
            :key="script.integrity"
            :class="code"
            >{{ script.integrity }}</code
          >
          <span class="text-body-sm text-success flex items-center gap-1">
            <Check class="size-4" aria-hidden="true" />
            {{ t('dashboard.store.confirm.integrityNote') }}
          </span>
        </dd>
        <template v-if="widget.sizeKb !== undefined">
          <dt class="font-semibold">{{ t('dashboard.store.confirm.size') }}</dt>
          <dd>
            {{
              t('dashboard.store.confirm.sizeValue', { size: widget.sizeKb })
            }}
          </dd>
        </template>
        <dt class="font-semibold">{{ t('dashboard.store.confirm.runsIn') }}</dt>
        <dd>
          {{
            settings.isolation === 'dom'
              ? t('dashboard.store.confirm.runsDom')
              : t('dashboard.store.confirm.runsFrame', { host })
          }}
        </dd>
        <dt class="font-semibold">
          {{ t('dashboard.store.confirm.canReach') }}
        </dt>
        <dd>{{ t('dashboard.store.confirm.canReachValue') }}</dd>
        <dt class="font-semibold">
          {{ t('dashboard.store.confirm.fromLink') }}
        </dt>
        <dd class="min-w-0">
          <ul v-if="linkOptions.length" class="flex min-w-0 flex-col gap-1">
            <li
              v-for="[key, value] in linkOptions"
              :key="key"
              class="min-w-0 [overflow-wrap:anywhere]"
              data-testid="store-confirm-option"
            >
              <code class="font-mono">{{ key }}</code> = {{ value }}
            </li>
          </ul>
          <span v-else>{{ t('dashboard.store.confirm.fromLinkNone') }}</span>
          <p class="text-body-sm text-ink-muted">
            {{ t('dashboard.store.confirm.fromLinkNote') }}
          </p>
        </dd>
      </dl>
      <Alert
        v-if="refusal"
        tone="danger"
        :title="t('dashboard.store.confirm.refusedTitle')"
        data-testid="store-confirm-refusal"
      >
        {{ refusal }}
      </Alert>
      <ul class="text-body list-disc pl-5">
        <li>{{ t('dashboard.store.confirm.pointPublisher') }}</li>
        <li>{{ t('dashboard.store.confirm.pointVersion') }}</li>
        <li>{{ t('dashboard.store.confirm.pointHighlight') }}</li>
      </ul>
    </div>
    <template #footer>
      <div v-if="widget" class="w-full">
        <Checkbox v-model="trusted" :label="trust" />
      </div>
      <Button variant="ghost" @click="emit('cancel')">{{
        t('dashboard.store.confirm.cancel')
      }}</Button>
      <Button
        v-if="widget"
        :disabled="!trusted || !ready || !!refusal"
        @click="emit('continue')"
      >
        {{ t('dashboard.store.confirm.continue') }}
        <template #trailing
          ><ChevronRight class="size-4" aria-hidden="true"
        /></template>
      </Button>
    </template>
  </Modal>
</template>
