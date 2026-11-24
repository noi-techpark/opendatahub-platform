<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRevisions } from '../../../composables/use-engine.ts'
import LoadMore from '../../LoadMore.vue'
import SelectField from '../../form/SelectField.vue'
import { pinOptions } from './binding-text.ts'

const model = defineModel<string>({ required: true })
const props = defineProps<{
  flow: string
  hint: string
  disabled?: boolean
}>()

const { t } = useMessages()
const revisions = useRevisions(
  'flows',
  () => props.flow,
  () => Boolean(props.flow),
)
const options = computed(() =>
  pinOptions(
    t,
    revisions.data.value?.pages.flatMap((page) => page.items) ?? [],
    model.value,
  ),
)
</script>

<template>
  <div class="flex flex-col gap-1">
    <SelectField
      v-model="model"
      :label="t('backoffice.pipelines.bindings.revision.label')"
      :options="options"
      :disabled="disabled"
      :hint="hint"
    />
    <LoadMore
      :has-more="Boolean(revisions.hasNextPage.value)"
      :loading="revisions.isFetchingNextPage.value"
      :label="t('backoffice.pipelines.bindings.revision.older')"
      @more="revisions.fetchNextPage()"
    />
  </div>
</template>
