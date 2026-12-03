<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { Alert, Button, Modal, Toggle } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppContext } from '../../context.ts'
import { useConsoleSettings } from '../../composables/use-console-settings.ts'
import { resumableStoreLink } from '../../dashboard/store-link.ts'
import { DANGER_ZONE_ID, RETURN_PARAMETER } from '../../settings/danger-zone.ts'
import ErrorNotice from '../ErrorNotice.vue'

const { t } = useMessages()
const route = useRoute()
const router = useRouter()
const settings = useConsoleSettings()
settings.ensure()

// Where store widgets run in the console page itself, they do see the session.
const dom = useAppContext().config.storeWidgets?.isolation === 'dom'
const confirming = ref(false)
const result = ref<'saved' | 'failed' | null>(null)

const riskId = 'danger-zone-store-widgets-risk'
const on = computed(() => settings.settings.value.storeWidgets)
// The store link that sent the person here, opened again once store widgets are on.
const resume = computed(() => resumableStoreLink(route.query[RETURN_PARAMETER]))

async function save(storeWidgets: boolean) {
  result.value = null
  const saved = await settings.save({ storeWidgets })
  result.value = saved ? 'saved' : 'failed'
  return saved
}

function change(next: boolean) {
  if (!next) {
    void save(false)
    return
  }
  result.value = null
  confirming.value = true
}

async function confirm() {
  if (!(await save(true))) return
  confirming.value = false
  if (resume.value) await router.push(resume.value)
}
</script>

<template>
  <section
    :id="DANGER_ZONE_ID"
    class="rounded-control border-danger bg-surface flex flex-col gap-4 border p-5"
    aria-labelledby="danger-zone-title"
    data-testid="danger-zone"
  >
    <h2 id="danger-zone-title" class="text-body-lg font-bold">
      {{ t('console.profile.danger.title') }}
    </h2>

    <ErrorNotice
      v-if="settings.status.value === 'error'"
      :message="t('console.profile.danger.loadFailed')"
      @retry="settings.load"
    />

    <div class="flex items-start justify-between gap-4">
      <div class="flex flex-col gap-2">
        <p class="text-body font-bold" aria-hidden="true">
          {{ t('console.profile.danger.storeWidgets') }}
        </p>
        <p :id="riskId" class="text-body text-ink-muted">
          {{ t('console.profile.danger.storeWidgetsBody') }}
        </p>
      </div>
      <Toggle
        :model-value="on"
        :label="t('console.profile.danger.storeWidgets')"
        :aria-describedby="riskId"
        :disabled="settings.status.value !== 'ready' || settings.saving.value"
        @update:model-value="change"
      />
    </div>

    <Alert v-if="resume && !on" tone="warning">
      {{ t('console.profile.danger.resume') }}
    </Alert>
    <Alert v-if="result === 'failed' && !confirming" tone="danger">
      {{ t('console.profile.danger.saveFailed') }}
    </Alert>
    <Alert v-else-if="result === 'saved'" tone="success">
      {{
        on
          ? t('console.profile.danger.savedOn')
          : t('console.profile.danger.savedOff')
      }}
    </Alert>

    <Modal
      v-model:open="confirming"
      :title="t('console.profile.danger.confirmTitle')"
      :description="t('console.profile.danger.pointOthers')"
      :close-label="t('common.close')"
      size="sm"
    >
      <template #icon><TriangleAlert /></template>
      <ul class="text-body flex list-disc flex-col gap-2 pl-5">
        <li>{{ t('console.profile.danger.pointReach') }}</li>
        <li>
          {{
            dom
              ? t('console.profile.danger.pointNeverDom')
              : t('console.profile.danger.pointNever')
          }}
        </li>
      </ul>
      <Alert v-if="result === 'failed'" tone="danger">
        {{ t('console.profile.danger.saveFailed') }}
      </Alert>
      <template #footer>
        <Button @click="confirming = false">{{ t('common.cancel') }}</Button>
        <Button
          variant="danger"
          :loading="settings.saving.value"
          @click="confirm"
        >
          {{ t('console.profile.danger.confirm') }}
        </Button>
      </template>
    </Modal>
  </section>
</template>
