<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRevisions, useScript } from '../../../composables/use-engine.ts'
import LoadMore from '../../LoadMore.vue'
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
const revisions = useRevisions('scripts', () => props.script)
const options = computed(() =>
  pinOptions(
    t,
    revisions.data.value?.pages.flatMap((page) => page.items) ?? [],
    model.value,
    detail.data.value?.script.activeRevision,
  ),
)
</script>

<template>
  <div class="flex flex-col gap-1" :data-script-pin="script">
    <SelectField
      v-model="model"
      :label="script"
      :options="options"
      :disabled="disabled"
      :hint="note"
    />
    <LoadMore
      :has-more="Boolean(revisions.hasNextPage.value)"
      :loading="revisions.isFetchingNextPage.value"
      :label="t('backoffice.pipelines.bindings.revision.older')"
      @more="revisions.fetchNextPage()"
    />
  </div>
</template>
