<script setup lang="ts">
import { Button, PageHeader, Select, TextInput } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useMe } from '@opendatahub/identity/vue'
import { computed } from 'vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import DangerZoneSection from '../components/profile/DangerZoneSection.vue'
import EmailSection from '../components/profile/EmailSection.vue'
import NameSection from '../components/profile/NameSection.vue'
import PasswordSection from '../components/profile/PasswordSection.vue'
import { useAccountCapabilities } from '../composables/use-account-capabilities.ts'
import { useLanguage } from '../composables/use-language.ts'
import { useStoreGate } from '../composables/use-store-gate.ts'
import { fieldLabelClass, panelClass } from '../ui/classes.ts'

const { t } = useMessages()
const me = useMe()
const language = useLanguage()
const account = useAccountCapabilities()
// The person's choice exists only while the operator's switch lets store widgets run at all.
const { deployment: storeWidgets } = useStoreGate()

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

    <NameSection />

    <section :class="[panelClass, 'flex flex-col gap-4']" aria-label="Account">
      <div class="grid gap-x-4 gap-y-4 sm:grid-cols-2">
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
    </section>

    <p
      v-if="account.status.value === 'loading'"
      class="text-ink-muted"
      role="status"
    >
      {{ t('common.loading') }}
    </p>
    <ErrorNotice
      v-else-if="account.status.value === 'error'"
      :message="t('console.profile.capabilitiesFailed')"
      @retry="account.load"
    />
    <template v-else-if="account.capabilities.value">
      <template v-if="account.capabilities.value.canChangeEmail">
        <EmailSection />
      </template>
      <template v-if="account.capabilities.value.canChangePassword">
        <PasswordSection />
      </template>
      <p
        v-if="
          !account.capabilities.value.canChangeEmail ||
          !account.capabilities.value.canChangePassword
        "
        class="text-body text-ink-muted"
      >
        {{ t('console.profile.managedElsewhere') }}
      </p>
    </template>

    <DangerZoneSection v-if="storeWidgets" />
  </div>
</template>
