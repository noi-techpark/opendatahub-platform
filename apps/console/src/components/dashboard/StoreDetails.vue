<script setup lang="ts">
import { Accordion } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { storeFrameUrl } from '@opendatahub/config'
import type { StoreWidgets } from '@opendatahub/config'
import { computed } from 'vue'
import type { StoreWidget } from '../../dashboard/store-api.ts'

const props = defineProps<{
  widget: StoreWidget
  settings: StoreWidgets
  /** What the link gave the widget: a name and its value. */
  options: [string, string][]
}>()

const { t } = useMessages()

const host = computed(
  () =>
    new URL(storeFrameUrl(props.settings.hostUrl, props.widget.ref.id)).host,
)
const code =
  'text-body-sm bg-surface-sunken rounded-control block break-all p-2 font-mono'
</script>

<template>
  <Accordion
    :items="[{ value: 'details', label: t('dashboard.store.details.summary') }]"
    data-testid="store-details"
  >
    <template #details>
      <dl
        class="text-body-sm grid gap-x-4 gap-y-3 sm:grid-cols-[7.5rem_minmax(0,1fr)]"
      >
        <dt class="font-semibold">
          {{ t('dashboard.store.details.publisher') }}
        </dt>
        <dd>
          {{
            widget.publisher || t('dashboard.store.details.publisherUnknown')
          }}
        </dd>
        <dt class="font-semibold">
          {{ t('dashboard.store.details.version') }}
        </dt>
        <dd>
          <span class="font-mono">{{ widget.ref.version }}</span>
          {{ t('dashboard.store.details.versionNote') }}
        </dd>
        <dt class="font-semibold">{{ t('dashboard.store.details.script') }}</dt>
        <dd class="flex flex-col gap-1">
          <code
            v-for="script in widget.scripts"
            :key="script.url"
            :class="code"
            >{{ script.url }}</code
          >
          <span class="text-ink-muted">{{
            t('dashboard.store.details.scriptNote')
          }}</span>
        </dd>
        <dt class="font-semibold">
          {{ t('dashboard.store.details.integrity') }}
        </dt>
        <dd class="flex flex-col gap-1">
          <code
            v-for="script in widget.scripts"
            :key="script.integrity"
            :class="code"
            >{{ script.integrity }}</code
          >
          <span class="text-ink-muted">{{
            t('dashboard.store.details.integrityNote')
          }}</span>
        </dd>
        <template v-if="widget.sizeKb !== undefined">
          <dt class="font-semibold">{{ t('dashboard.store.details.size') }}</dt>
          <dd>
            {{
              t('dashboard.store.details.sizeValue', { size: widget.sizeKb })
            }}
          </dd>
        </template>
        <dt class="font-semibold">{{ t('dashboard.store.details.runsIn') }}</dt>
        <dd>
          {{
            settings.isolation === 'dom'
              ? t('dashboard.store.details.runsDom')
              : t('dashboard.store.details.runsFrame', { host })
          }}
        </dd>
        <dt class="font-semibold">
          {{ t('dashboard.store.details.canReach') }}
        </dt>
        <dd>{{ t('dashboard.store.details.canReachValue') }}</dd>
        <dt class="font-semibold">
          {{ t('dashboard.store.details.fromLink') }}
        </dt>
        <dd class="min-w-0">
          <ul v-if="options.length" class="flex min-w-0 flex-col gap-1">
            <li
              v-for="[key, value] in options"
              :key="key"
              class="min-w-0 [overflow-wrap:anywhere]"
              data-testid="store-confirm-option"
            >
              <code class="font-mono">{{ key }}</code> = {{ value }}
            </li>
          </ul>
          <span v-else>{{ t('dashboard.store.details.fromLinkNone') }}</span>
        </dd>
      </dl>
      <p class="text-body-sm text-ink-muted mt-3">
        {{ t('dashboard.store.details.later') }}
      </p>
    </template>
  </Accordion>
</template>
