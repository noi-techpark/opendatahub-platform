<script setup lang="ts">
import { Search } from '@lucide/vue'
import type { SubjectRegistry } from '@opendatahub/catalog-ui'
import { ChangelogSubjectPicker } from '@opendatahub/catalog-ui/vue/changelog'
import type { Locale } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{ registry: SubjectRegistry; lang: Locale }>()
defineEmits<{ pick: [key: string] }>()

const { t } = useMessages()
</script>

<template>
  <div class="max-w-search">
    <ChangelogSubjectPicker
      :registry="registry"
      :lang="lang"
      :label="t('discovery.changelog.subjectFilter')"
      hide-label
      size="lg"
      clear-on-pick
      :placeholder="t('discovery.changelog.subjectPlaceholder')"
      @pick="$emit('pick', $event)"
    >
      <template #leading><Search aria-hidden="true" /></template>
    </ChangelogSubjectPicker>
  </div>
</template>
