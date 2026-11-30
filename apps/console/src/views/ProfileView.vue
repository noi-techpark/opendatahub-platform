<script setup lang="ts">
import { Button, PageHeader, Select, TextInput } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useMe } from '@opendatahub/identity/vue'
import { computed } from 'vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import { useLanguage } from '../composables/use-language.ts'
import { fieldLabelClass } from '../ui/classes.ts'

const { t } = useMessages()
const me = useMe()
const language = useLanguage()

const person = computed(() => me.data.value)
</script>

<template>
  <div class="max-w-form flex flex-col gap-6">
    <PageHeader :title="t('console.profile.title')" />

    <ErrorNotice
      v-if="me.status.value === 'error'"
      :message="t('console.profile.loadFailed')"
      @retry="me.load"
    />

    <form class="flex flex-col gap-6" @submit.prevent>
      <div class="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        <TextInput
          :model-value="person?.name ?? ''"
          :label="t('console.profile.fullName')"
          autocomplete="name"
          readonly
        />
        <TextInput
          :model-value="person?.email ?? ''"
          :label="t('console.profile.email')"
          type="email"
          autocomplete="email"
          readonly
        />
        <TextInput
          :model-value="person?.username ?? ''"
          :label="t('console.profile.username')"
          autocomplete="username"
          readonly
        />
        <TextInput
          :model-value="person?.id ?? ''"
          :label="t('console.profile.userId')"
          class="font-mono"
          readonly
        />
        <div>
          <span :class="[fieldLabelClass, 'mb-1 block']" aria-hidden="true">{{
            t('console.profile.language')
          }}</span>
          <Select
            :label="t('console.profile.language')"
            :options="language.options.value"
            :model-value="language.current.value"
            block
            @update:model-value="language.choose"
          />
          <p class="text-caption text-ink-muted mt-2">
            {{ t('console.profile.languageHint') }}
          </p>
        </div>
      </div>

      <div
        v-if="language.unsaved.value"
        class="flex flex-col items-start gap-2"
      >
        <p class="text-body text-ink-muted">
          {{ t('console.profile.languageNotSaved') }}
        </p>
        <Button @click="language.saveCurrent">
          {{
            t('console.profile.languageSave', {
              language: language.currentName.value,
            })
          }}
        </Button>
      </div>
    </form>
  </div>
</template>
