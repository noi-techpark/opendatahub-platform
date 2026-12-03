<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { Button, InlineNotice } from 'opendatahub-vue-design'
import type { Options } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { hasOptions, manifestById } from '../../dashboard/manifests.ts'
import { editableFields, storedOptions } from '../../dashboard/options.ts'
import type { PlacedWidget } from '../../dashboard/types.ts'
import OptionsForm from './OptionsForm.vue'
import WidgetHost from './WidgetHost.vue'

const props = defineProps<{ widget: PlacedWidget }>()

const emit = defineEmits<{
  apply: [options: Options]
  close: []
}>()

const { t } = useMessages()
const manifest = computed(() => manifestById(props.widget.type))
const copy = () => JSON.parse(JSON.stringify(props.widget.options)) as Options
const local = ref<Options>(copy())
watch(
  () => props.widget.id,
  () => (local.value = copy()),
)

const corrected = computed(() =>
  manifest.value
    ? storedOptions(manifest.value, local.value).options
    : local.value,
)
const advanced = computed(() =>
  manifest.value
    ? editableFields(manifest.value.options, local.value, { part: 'advanced' })
    : [],
)
const configurable = computed(
  () => !!manifest.value && hasOptions(manifest.value),
)
</script>

<template>
  <div class="flex flex-col gap-5 p-5">
    <div
      class="rounded-control border-line h-72 overflow-hidden border sm:h-96"
      role="group"
      :aria-label="t('dashboard.configure.preview')"
    >
      <WidgetHost :widget="{ type: widget.type, options: corrected }" />
    </div>
    <template v-if="manifest && configurable">
      <OptionsForm v-model="local" :schema="manifest.options" part="basic" />
      <details
        v-if="advanced.length"
        class="group"
        data-testid="configure-advanced"
      >
        <summary
          class="text-body-sm flex cursor-pointer list-none items-center gap-1 font-semibold [&::-webkit-details-marker]:hidden"
        >
          <ChevronRight
            class="size-4 transition-transform group-open:rotate-90"
            aria-hidden="true"
          />
          {{ t('dashboard.rail.advanced') }}
        </summary>
        <OptionsForm
          v-model="local"
          :schema="manifest.options"
          part="advanced"
          class="mt-4"
        />
      </details>
    </template>
    <InlineNotice v-else tone="sunken">{{
      t('dashboard.configure.noOptions')
    }}</InlineNotice>
    <div class="flex flex-wrap gap-3">
      <Button @click="emit('apply', corrected)">{{
        t('dashboard.configure.apply')
      }}</Button>
      <Button variant="ghost" @click="emit('close')">{{
        t('dashboard.configure.cancel')
      }}</Button>
    </div>
  </div>
</template>
