<script setup lang="ts">
import { Button, PageHeader, SmartLink } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { useAppContext } from '../context.ts'

const { t } = useMessages()
const { config } = useAppContext()

const linkClass =
  'font-bold text-ink underline underline-offset-2 hover:text-ink-muted'
</script>

<template>
  <div class="flex flex-col gap-8">
    <PageHeader
      :title="t('console.firstAccess.title')"
      :description="t('console.firstAccess.description')"
    />
    <ul class="max-w-form flex flex-col gap-4">
      <li>
        <a :href="config.appUrls.discovery" :class="linkClass">{{
          t('console.firstAccess.explore')
        }}</a>
        <p class="text-body text-ink-muted mt-1">
          {{ t('console.firstAccess.exploreBody') }}
        </p>
      </li>
      <li>
        <SmartLink href="/tokens" :class="linkClass">{{
          t('console.firstAccess.tokens')
        }}</SmartLink>
        <p class="text-body text-ink-muted mt-1">
          {{ t('console.firstAccess.tokensBody') }}
        </p>
      </li>
      <li>
        <SmartLink href="/settings" :class="linkClass">{{
          t('console.firstAccess.settings')
        }}</SmartLink>
        <p class="text-body text-ink-muted mt-1">
          {{ t('console.firstAccess.settingsBody') }}
        </p>
      </li>
    </ul>
    <div>
      <Button variant="primary" size="lg" :href="config.appUrls.discovery">
        {{ t('console.firstAccess.start') }}
      </Button>
    </div>
  </div>
</template>
