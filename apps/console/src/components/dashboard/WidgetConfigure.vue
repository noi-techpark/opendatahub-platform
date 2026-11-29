<script setup lang="ts">
import { Button, InlineNotice } from 'opendatahub-vue-design'
import type { Options } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { hasOptions, manifestById } from '../../dashboard/manifests.ts'
import { storedOptions } from '../../dashboard/options.ts'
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
const configurable = computed(
  () => !!manifest.value && hasOptions(manifest.value),
)
</script>

<template>
  <div class="flex flex-col gap-5 p-5">
    <div
      class="rounded-control border-line h-56 overflow-hidden border sm:h-64"
      role="group"
      :aria-label="t('dashboard.configure.preview')"
    >
      <WidgetHost :widget="{ type: widget.type, options: corrected }" />
    </div>
    <OptionsForm
      v-if="manifest && configurable"
      v-model="local"
      :schema="manifest.options"
    />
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
