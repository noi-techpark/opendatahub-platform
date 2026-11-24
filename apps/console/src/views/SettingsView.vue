<script setup lang="ts">
import { Button, FactList, PageHeader, Select } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { useMe } from '@opendatahub/identity/vue'
import { computed } from 'vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import { useLanguage } from '../composables/use-language.ts'
import { useAppContext } from '../context.ts'

const { t } = useMessages()
const { config } = useAppContext()
const me = useMe()
const language = useLanguage()

const accountUrl = `${config.keycloak.url}/realms/${config.keycloak.realm}/account`

const facts = computed(() => {
  const person = me.data.value
  const none = t('console.settings.profile.none')
  return [
    { label: t('console.settings.profile.name'), value: person?.name || none },
    {
      label: t('console.settings.profile.username'),
      value: person?.username || none,
    },
    {
      label: t('console.settings.profile.email'),
      value: person?.email || none,
    },
    {
      label: t('console.settings.profile.userId'),
      value: person?.id ?? none,
      mono: true,
    },
  ]
})
</script>

<template>
  <div class="max-w-form flex flex-col gap-8">
    <PageHeader
      :title="t('console.settings.title')"
      :description="t('console.settings.description')"
    />

    <section aria-labelledby="language-heading" class="flex flex-col gap-3">
      <h2 id="language-heading" class="text-title-md">
        {{ t('console.settings.language.title') }}
      </h2>
      <p class="text-body text-ink-muted">
        {{ t('console.settings.language.description') }}
      </p>
      <div class="max-w-xs">
        <Select
          :label="t('console.settings.language.label')"
          :options="language.options.value"
          :model-value="language.current.value"
          block
          @update:model-value="language.choose"
        />
      </div>
      <div
        v-if="language.unsaved.value"
        class="flex flex-col items-start gap-2"
      >
        <p class="text-body text-ink-muted">
          {{ t('console.settings.language.notSaved') }}
        </p>
        <Button @click="language.saveCurrent">
          {{
            t('console.settings.language.save', {
              language: language.currentName.value,
            })
          }}
        </Button>
      </div>
    </section>

    <section aria-labelledby="profile-heading" class="flex flex-col gap-3">
      <h2 id="profile-heading" class="text-title-md">
        {{ t('console.settings.profile.title') }}
      </h2>
      <p class="text-body text-ink-muted">
        {{ t('console.settings.profile.description') }}
      </p>
      <ErrorNotice
        v-if="me.status.value === 'error'"
        :message="t('console.settings.loadFailed')"
        @retry="me.load"
      />
      <FactList v-else-if="me.ready.value" :items="facts" variant="wide" />
      <p v-else class="text-ink-muted" role="status">
        {{ t('common.loading') }}
      </p>
      <div class="flex flex-col items-start gap-2">
        <Button :href="accountUrl">{{
          t('console.settings.profile.manage')
        }}</Button>
        <p class="text-body-sm text-ink-muted">
          {{ t('console.settings.profile.manageHint') }}
        </p>
      </div>
    </section>
  </div>
</template>
