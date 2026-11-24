<script setup lang="ts">
import {
  Alert,
  Breadcrumb,
  Button,
  PageHeader,
  focusRing,
  type BreadcrumbItem,
} from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{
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
</script>

<template>
  <form novalidate @submit.prevent="$emit('save')">
    <div class="pb-4">
      <PageHeader :title="title">
        <template #breadcrumb>
          <Breadcrumb
            :items="trail"
            size="sm"
            :label="t('backoffice.editor.breadcrumb')"
          />
        </template>
      </PageHeader>
      <div class="mt-6 md:flex md:gap-8">
        <nav
          :aria-label="t('backoffice.editor.sections')"
          class="bg-surface top-4 z-10 self-start py-3 md:sticky md:w-52 md:shrink-0"
        >
          <a
            v-for="section in sections"
            :key="section.id"
            :href="`#${section.id}`"
            :class="[
              'text-body hover:bg-surface-muted rounded-control block px-3 py-1 font-semibold',
              focusRing,
            ]"
          >
            {{ section.label }}
          </a>
        </nav>
        <div class="min-w-0 flex-1 pb-24 md:py-3">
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
    </div>
    <div class="border-line bg-surface sticky bottom-0 z-10 border-t">
      <div class="flex flex-col gap-2 py-3">
        <Alert v-if="error" tone="danger">{{ error }}</Alert>
        <Alert v-else-if="saved" tone="success">
          {{ t('backoffice.editor.saved') }}
        </Alert>
        <div class="flex flex-wrap justify-end gap-3">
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
        </div>
      </div>
    </div>
  </form>
</template>
