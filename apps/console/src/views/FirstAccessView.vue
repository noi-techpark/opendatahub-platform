<script setup lang="ts">
import { Database, KeyRound, Languages } from '@lucide/vue'
import { ActionList, Button, Modal } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAppContext } from '../context.ts'

const { t } = useMessages()
const router = useRouter()
const { config } = useAppContext()

const welcomeOpen = ref(true)
const items = computed(() => [
  {
    title: t('console.firstAccess.explore'),
    description: t('console.firstAccess.exploreBody'),
    href: config.appUrls.discovery,
    icon: Database,
  },
  {
    title: t('console.firstAccess.tokens'),
    description: t('console.firstAccess.tokensBody'),
    href: '/credentials',
    icon: KeyRound,
  },
  {
    title: t('console.firstAccess.language'),
    description: t('console.firstAccess.languageBody'),
    href: '/profile',
    icon: Languages,
  },
])

// Closing the welcome lands on the overview; the primary action goes exploring instead.
watch(welcomeOpen, (open) => {
  if (!open) void router.push('/')
})
</script>

<template>
  <div class="flex flex-col gap-4" aria-hidden="true">
    <span class="rounded-inner bg-line h-[30px] w-[260px] max-w-full" />
    <div class="grid gap-4 sm:grid-cols-3">
      <span
        v-for="n in 3"
        :key="n"
        class="rounded-control bg-surface-muted h-[140px]"
      />
    </div>
    <span class="rounded-control bg-surface-muted h-[200px]" />
  </div>
  <Modal
    v-model:open="welcomeOpen"
    size="lg"
    title-size="lg"
    :title="t('console.firstAccess.title')"
    :description="t('console.firstAccess.description')"
    :close-label="t('common.close')"
  >
    <ActionList :items="items" />
    <template #footer>
      <Button
        variant="primary"
        size="lg"
        block
        :href="config.appUrls.discovery"
      >
        {{ t('console.firstAccess.start') }}
      </Button>
    </template>
  </Modal>
</template>
