<script setup lang="ts">
import { Lock } from '@lucide/vue'
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import type { MessageKey } from '@opendatahub/i18n'
import { computed } from 'vue'
import type { StoreNoticeState } from '../../composables/use-store-gate.ts'
import { dangerZoneHref } from '../../settings/danger-zone.ts'

const props = defineProps<{
  state: StoreNoticeState
  /** What the gate keeps out: a store link (`/add`) or a widget saved on the dashboard. */
  subject: 'link' | 'widget'
  /** The store link to open again once the person opts in. */
  returnTo?: string
}>()

const emit = defineEmits<{ retry: [] }>()

const { t } = useMessages()

interface Notice {
  title: MessageKey
  body: MessageKey[]
}

// The words for each gate state and what it keeps out; the actions depend on the state alone.
const notices: Record<
  'link' | 'widget',
  Record<Exclude<StoreNoticeState, 'checking'>, Notice>
> = {
  link: {
    off: {
      title: 'dashboard.store.refused.title',
      body: ['dashboard.store.refused.body'],
    },
    'opted-out': {
      title: 'dashboard.store.optIn.title',
      body: [
        'dashboard.store.optIn.linkBody',
        'dashboard.store.optIn.linkNote',
      ],
    },
    unreadable: {
      title: 'dashboard.store.optIn.unreadableTitle',
      body: ['dashboard.store.optIn.unreadable'],
    },
  },
  widget: {
    off: {
      title: 'dashboard.store.offTitle',
      body: ['dashboard.store.offBody'],
    },
    'opted-out': {
      title: 'dashboard.store.optIn.title',
      body: ['dashboard.store.optIn.widgetBody'],
    },
    unreadable: {
      title: 'dashboard.store.optIn.unreadableTitle',
      body: ['dashboard.store.optIn.unreadable'],
    },
  },
}

const notice = computed(() =>
  props.state === 'checking' ? undefined : notices[props.subject][props.state],
)
const page = computed(() => props.subject === 'link')
</script>

<template>
  <p
    v-if="!notice"
    class="text-body-sm text-ink-muted"
    role="status"
    data-testid="store-gate-notice"
    data-state="checking"
  >
    {{ t('dashboard.store.optIn.checking') }}
  </p>
  <div
    v-else
    class="flex flex-col items-start gap-3"
    :role="state === 'unreadable' ? 'alert' : undefined"
    data-testid="store-gate-notice"
    :data-state="state"
  >
    <component
      :is="page ? 'h2' : 'p'"
      :id="page ? 'store-refused-title' : undefined"
      :class="[
        'flex items-center gap-2 font-bold',
        page ? 'text-heading' : 'text-body',
      ]"
    >
      <Lock :class="page ? 'size-5' : 'size-4'" aria-hidden="true" />
      {{ t(notice.title) }}
    </component>
    <p
      v-for="key in notice.body"
      :key="key"
      :class="page ? 'text-body' : 'text-body-sm text-ink-muted'"
    >
      {{ t(key) }}
    </p>
    <div class="flex flex-wrap items-center gap-3">
      <Button
        v-if="state === 'opted-out'"
        :variant="page ? 'primary' : 'secondary'"
        :size="page ? 'md' : 'sm'"
        :href="dangerZoneHref(returnTo)"
        >{{ t('dashboard.store.optIn.toDangerZone') }}</Button
      >
      <Button
        v-else-if="state === 'unreadable'"
        :size="page ? 'md' : 'sm'"
        @click="emit('retry')"
        >{{ t('dashboard.store.retry') }}</Button
      >
      <slot />
    </div>
  </div>
</template>
