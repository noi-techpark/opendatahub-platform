<script setup lang="ts">
import { Button, PageHeader, container } from 'opendatahub-vue-design'
import { useSession } from '@opendatahub/auth/vue'
import { useMessages } from '@opendatahub/i18n/vue'

const { t } = useMessages()
const session = useSession()
</script>

<template>
  <div :class="[container, 'flex flex-col gap-6 py-10']">
    <PageHeader
      :title="t('auth.signInRequired.title')"
      :description="t('auth.signInRequired.body')"
    />
    <div>
      <Button variant="primary" data-tour="sign-in" @click="session.signIn()">
        {{ t('auth.signInRequired.action') }}
      </Button>
    </div>
  </div>
</template>
