<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import { Alert, Button, CodePanel } from 'opendatahub-vue-design'
import { elapsed, type LiveFeed } from '@opendatahub/catalog-ui'
import { FeedError, useLiveFeed } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, onScopeDispose, ref } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'

const props = defineProps<{ feed: LiveFeed }>()

const { t } = useMessages()
const { number } = useContentLanguage()
const live = useLiveFeed(props.feed)

const now = ref(Date.now())
const clock = setInterval(() => {
  now.value = Date.now()
}, 1000)
onScopeDispose(() => clearInterval(clock))

const updated = computed(() => {
  if (live.updatedAt.value === undefined) return ''
  const passed = elapsed(
    new Date(live.updatedAt.value).toISOString(),
    now.value,
  )
  if (!passed || passed.unit === 'now') {
    return t('discovery.distribution.reachability.ago.now')
  }
  return t(`discovery.distribution.reachability.ago.${passed.unit}`, {
    count: passed.amount,
  })
})

const failure = computed(() => {
  const error = live.error.value
  if (error === undefined) return ''
  if (error instanceof FeedError && error.reason === 'status') {
    return t('discovery.distribution.live.status', {
      status: error.status ?? 0,
    })
  }
  if (error instanceof FeedError && error.reason === 'size') {
    return t('discovery.distribution.live.size')
  }
  if (error instanceof FeedError) return t('discovery.distribution.live.format')
  return t('discovery.distribution.live.failed')
})

const sample = computed(() => live.data.value)
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="live-heading">
    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div>
        <h2 id="live-heading" class="text-kpi">
          {{ t('discovery.distribution.live.title') }}
        </h2>
        <p class="text-body text-ink-muted">
          {{ t('discovery.distribution.live.note') }}
        </p>
      </div>
      <div class="flex items-center gap-3">
        <span
          v-if="updated"
          class="text-body-sm text-ink-muted"
          data-testid="live-updated"
        >
          {{ t('discovery.distribution.live.updated', { ago: updated }) }}
        </span>
        <Button size="sm" :loading="live.loading.value" @click="live.refresh()">
          <template #leading>
            <RefreshCw class="size-4" aria-hidden="true" />
          </template>
          {{ t('discovery.distribution.live.refresh') }}
        </Button>
      </div>
    </div>
    <Alert
      v-if="failure"
      tone="warning"
      :title="t('discovery.distribution.live.errorTitle')"
    >
      {{ failure }} {{ t('discovery.distribution.live.fallback') }}
    </Alert>
    <template v-if="sample">
      <p v-if="sample.truncated" class="text-body-sm text-ink-muted">
        <template v-if="sample.count !== undefined">
          {{
            t('discovery.distribution.live.entities', {
              count: number(sample.count),
              shown: sample.shown ?? 0,
            })
          }}
        </template>
        {{ t('discovery.distribution.live.truncated') }}
      </p>
      <CodePanel
        :label="t('discovery.distribution.live.label')"
        hide-label
        :code="sample.text"
        :line-numbers="false"
        copy-icon-only
        :copy-label="t('discovery.distribution.live.copy')"
        :copied-label="t('discovery.distribution.copied')"
        :copy-failed-label="t('discovery.distribution.copyFailed')"
      />
    </template>
    <p v-else-if="!failure" class="text-ink-muted" role="status">
      {{ t('discovery.distribution.live.waiting') }}
    </p>
  </section>
</template>
