<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useAllRevisions, useScript } from '../../../composables/use-engine.ts'
import SelectField from '../../form/SelectField.vue'
import { pinOptions } from './binding-text.ts'

const model = defineModel<string>({ required: true })
const props = defineProps<{
  script: string
  // Why the script is listed, such as the steps that run it.
  note?: string
  disabled?: boolean
}>()

const { t } = useMessages()
const detail = useScript(() => props.script)
const revisions = useAllRevisions('scripts', () => props.script)
const options = computed(() =>
  pinOptions(
    t,
    revisions.data.value ?? [],
    model.value,
    detail.data.value?.script.activeRevision,
  ),
)
</script>

<template>
  <div :data-script-pin="script">
    <SelectField
      v-model="model"
      :label="script"
      :options="options"
      :disabled="disabled"
      :hint="note"
    />
  </div>
</template>
