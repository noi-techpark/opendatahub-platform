<script setup lang="ts">
import { Button, FormField, Radio } from 'opendatahub-vue-design'
import { changelogKinds, changelogSeverities } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { ChangelogState } from '../../api/types.ts'
import type { Errors } from '../../catalog/forms.ts'
import type { ChangelogDraft } from '../../changelog/forms.ts'
import SelectField from '../form/SelectField.vue'
import DateTimeField from './DateTimeField.vue'

const draft = defineModel<ChangelogDraft>({ required: true })
defineProps<{
  errors: Errors
  /** The state the catalog gave the stored entry; a published one is not published again. */
  stored?: ChangelogState
}>()

const { t } = useMessages()
const area = 'backoffice.changelog'
const maintenance = computed(() => draft.value.kind === 'maintenance')
const kindOptions = computed(() =>
  changelogKinds.map((kind) => ({
    value: kind,
    label: t(`changelog.kinds.${kind}`),
  })),
)

// The catalog derives the state from its own clock; a time a little in the past reads back as
// published even when this computer's clock runs ahead.
function publishNow() {
  draft.value.publishedAt = new Date(Date.now() - 30_000).toISOString()
}
</script>

<template>
  <SelectField
    v-model="draft.kind"
    :label="t(`${area}.fields.kind`)"
    :options="kindOptions"
  />
  <FormField :label="t(`${area}.fields.severity`)" group>
    <div class="flex flex-col gap-2">
      <Radio
        v-for="severity in changelogSeverities"
        :key="severity"
        v-model="draft.severity"
        name="changelog-severity"
        :value="severity"
        :label="t(`changelog.severities.${severity}`)"
        :description="t(`${area}.severityHelp.${severity}`)"
      />
    </div>
  </FormField>
  <div class="flex flex-col gap-2">
    <DateTimeField
      v-model="draft.publishedAt"
      :label="t(`${area}.fields.publishedAt`)"
      :hint="t(`${area}.hints.publishedAt`)"
      :placeholder="t(`${area}.hints.notSetDraft`)"
      optional
      :error="errors.publishedAt"
    />
    <div class="flex flex-wrap gap-2">
      <Button v-if="stored !== 'published'" size="sm" @click="publishNow">
        {{ t(`${area}.publishNow`) }}
      </Button>
      <Button
        v-if="draft.publishedAt"
        size="sm"
        variant="ghost"
        @click="draft.publishedAt = ''"
      >
        {{ t(`${area}.makeDraft`) }}
      </Button>
    </div>
  </div>
  <DateTimeField
    v-model="draft.effectiveAt"
    :label="
      maintenance
        ? t(`${area}.fields.windowStart`)
        : t(`${area}.fields.effectiveAt`)
    "
    :hint="
      maintenance
        ? t(`${area}.hints.windowStart`)
        : t(`${area}.hints.effectiveAt`)
    "
    :placeholder="t(`${area}.hints.notSet`)"
    optional
    :clear-label="t(`${area}.clearDate`)"
    :error="errors.effectiveAt"
  />
  <DateTimeField
    v-if="maintenance"
    v-model="draft.effectiveUntil"
    :label="t(`${area}.fields.windowEnd`)"
    :hint="t(`${area}.hints.windowEnd`)"
    :placeholder="t(`${area}.hints.notSet`)"
    optional
    :clear-label="t(`${area}.clearDate`)"
    :error="errors.effectiveUntil"
  />
</template>
