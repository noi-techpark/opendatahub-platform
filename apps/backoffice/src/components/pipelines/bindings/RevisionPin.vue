<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useAllRevisions } from '../../../composables/use-engine.ts'
import SelectField from '../../form/SelectField.vue'
import { pinOptions } from './binding-text.ts'

const model = defineModel<string>({ required: true })
const props = defineProps<{
  flow: string
  hint: string
  disabled?: boolean
}>()

const { t } = useMessages()
const revisions = useAllRevisions(
  'flows',
  () => props.flow,
  () => Boolean(props.flow),
)
const options = computed(() =>
  pinOptions(t, revisions.data.value ?? [], model.value),
)
</script>

<template>
  <SelectField
    v-model="model"
    :label="t('backoffice.pipelines.bindings.revision.label')"
    :options="options"
    :disabled="disabled"
    :hint="hint"
  />
</template>
