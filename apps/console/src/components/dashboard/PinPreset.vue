<script setup lang="ts">
import {
  Alert,
  Button,
  FactList,
  InlineNotice,
  Tag,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { Dashboard } from '../../composables/use-dashboard.ts'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import type { PinPreset } from '../../composables/use-pin-preset.ts'
import { useAppContext } from '../../context.ts'
import OptionsForm from './OptionsForm.vue'
import WidgetHost from './WidgetHost.vue'

const props = defineProps<{
  pin: PinPreset
  dash: Dashboard
}>()

const emit = defineEmits<{
  /** The person confirmed: add the widget with these options. */
  add: []
  /** Leave the pin and go on with the catalogue. */
  browse: []
  cancel: []
}>()

const { t } = useMessages()
const { config } = useAppContext()
const text = useManifestText()

const requestHref = computed(() => `mailto:${config.helpEmail}`)
const dashboardProblem = computed(() => {
  if (props.dash.status === 'error') return t('dashboard.pin.loadFailed')
  if (
    props.dash.status === 'unreadable' ||
    props.dash.status === 'unsupported'
  ) {
    return t('dashboard.pin.unreadable')
  }
  return undefined
})
const size = computed(() =>
  props.pin.manifest
    ? `${props.pin.manifest.defaultSize.w} × ${props.pin.manifest.defaultSize.h}`
    : '',
)
</script>

<template>
  <div class="flex flex-col gap-5 p-5" data-testid="pin-preset">
    <p
      v-if="dash.status === 'loading'"
      class="text-body text-ink-muted"
      role="status"
    >
      {{ t('dashboard.pin.loading') }}
    </p>

    <template v-else-if="pin.problem">
      <Alert tone="danger" :title="pin.problem.title">
        <p>{{ pin.problem.text }}</p>
      </Alert>
      <div class="flex flex-wrap gap-3">
        <Button v-if="dash.status === 'ready'" @click="emit('browse')">{{
          t('dashboard.pin.browse')
        }}</Button>
        <Button variant="ghost" @click="emit('cancel')">{{
          t('dashboard.catalogue.cancel')
        }}</Button>
      </div>
    </template>

    <template v-else-if="pin.manifest && !pin.allowed">
      <Alert tone="warning" :title="t('dashboard.pin.noRoleTitle')">
        <p>
          {{
            t('dashboard.pin.noRoleBody', {
              title: text.title(pin.manifest),
              role: pin.manifest.requiredRole ?? '',
              tool: pin.toolLabel,
            })
          }}
        </p>
        <div class="mt-3 flex flex-wrap gap-3">
          <Button size="sm" :href="requestHref">{{
            t('dashboard.host.requestAccess')
          }}</Button>
        </div>
      </Alert>
      <div class="flex flex-wrap gap-3">
        <Button v-if="dash.status === 'ready'" @click="emit('browse')">{{
          t('dashboard.pin.browse')
        }}</Button>
        <Button variant="ghost" @click="emit('cancel')">{{
          t('dashboard.catalogue.cancel')
        }}</Button>
      </div>
    </template>

    <template v-else-if="pin.manifest && pin.pin">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-heading">{{ text.title(pin.manifest) }}</h3>
          <Tag tone="muted">{{ pin.kindLabel }}</Tag>
        </div>
        <p class="text-body text-ink-muted mt-2">
          {{ t('dashboard.pin.fromTool', { tool: pin.toolLabel }) }}
        </p>
      </div>

      <div
        class="rounded-control border-line h-56 overflow-hidden border sm:h-64"
        role="group"
        :aria-label="t('dashboard.configure.preview')"
      >
        <WidgetHost :widget="{ type: pin.manifest.id, options: pin.options }" />
      </div>

      <FactList v-if="pin.facts.length" :items="pin.facts" />

      <OptionsForm
        v-if="pin.configurable"
        :model-value="pin.local"
        :schema="pin.manifest.options"
        @update:model-value="pin.setLocal"
      />

      <InlineNotice v-if="pin.adjusted" tone="sunken">{{
        t('dashboard.pin.adjusted', { fields: pin.adjusted })
      }}</InlineNotice>
      <InlineNotice v-if="pin.duplicate" tone="sunken">{{
        t('dashboard.pin.duplicate')
      }}</InlineNotice>
      <p class="text-body-sm text-ink-muted">
        {{ t('dashboard.pin.whereBody', { size }) }}
      </p>
      <Alert v-if="dash.full" tone="danger">{{
        t('dashboard.pin.full')
      }}</Alert>
      <Alert v-if="dashboardProblem" tone="warning">{{
        dashboardProblem
      }}</Alert>
      <p class="text-body-sm text-ink-muted">
        {{ t('dashboard.pin.unverified', { tool: pin.toolLabel }) }}
      </p>

      <div class="flex flex-wrap gap-3">
        <Button
          :disabled="dash.full || dash.status !== 'ready'"
          @click="emit('add')"
          >{{ t('dashboard.catalogue.add') }}</Button
        >
        <Button variant="ghost" @click="emit('cancel')">{{
          t('dashboard.catalogue.cancel')
        }}</Button>
      </div>
    </template>
  </div>
</template>
