<script setup lang="ts">
import {
  ActionBar,
  Alert,
  Breadcrumb,
  Button,
  PageHeader,
  SectionNav,
  type BreadcrumbItem,
} from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const props = defineProps<{
  title: string
  trail: BreadcrumbItem[]
  sections: { id: string; label: string }[]
  saving: boolean
  dirty: boolean
  saved?: boolean
  error?: string
}>()

defineEmits<{ save: []; discard: [] }>()

const { t } = useMessages()
const links = computed(() =>
  props.sections.map((section) => ({
    label: section.label,
    href: `#${section.id}`,
  })),
)
</script>

<template>
  <form novalidate class="flex flex-col gap-6" @submit.prevent="$emit('save')">
    <PageHeader :title="title">
      <template #breadcrumb>
        <Breadcrumb
          :items="trail"
          size="sm"
          :label="t('backoffice.editor.breadcrumb')"
        />
      </template>
    </PageHeader>
    <div class="md:flex md:gap-8">
      <div
        class="bg-surface top-[calc(var(--odh-header-height,65px)+1rem)] self-start md:sticky md:w-52 md:shrink-0"
      >
        <SectionNav :items="links" :label="t('backoffice.editor.sections')" />
      </div>
      <div class="min-w-0 flex-1 pb-6 pt-4 md:pt-0">
        <slot name="intro" />
        <div
          class="grid gap-8"
          :class="{ 'xl:grid-cols-[minmax(0,1fr)_20rem]': $slots.side }"
        >
          <div class="flex min-w-0 flex-col gap-8">
            <slot />
          </div>
          <div
            v-if="$slots.side"
            class="flex min-w-0 flex-col gap-6 self-start"
          >
            <slot name="side" />
          </div>
        </div>
      </div>
    </div>
    <ActionBar>
      <Alert v-if="error" tone="danger">{{ error }}</Alert>
      <Alert v-else-if="saved" tone="success">
        {{ t('backoffice.editor.saved') }}
      </Alert>
      <template #actions>
        <Button :disabled="!dirty || saving" @click="$emit('discard')">
          {{ t('backoffice.editor.discard') }}
        </Button>
        <Button
          type="submit"
          variant="primary"
          :disabled="saving"
          :loading="saving"
        >
          {{ saving ? t('backoffice.editor.saving') : t('common.save') }}
        </Button>
      </template>
    </ActionBar>
  </form>
</template>
