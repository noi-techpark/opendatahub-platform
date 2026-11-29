<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import {
  Alert,
  Button,
  CodePanel,
  CopyButton,
  SmartLink,
  focusRing,
} from 'opendatahub-vue-design'
import { FeedError, useContentSample } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'

const props = defineProps<{ url: string }>()

const { t } = useMessages()
const { number } = useContentLanguage()
const sample = useContentSample(props.url)

const failure = computed(() => {
  const error = sample.error.value
  if (!error) return ''
  const area = 'discovery.distribution.contentSample'
  if (error instanceof FeedError && error.reason === 'status') {
    return t(`${area}.status`, { status: error.status ?? 0 })
  }
  if (error instanceof FeedError && error.reason === 'size') {
    return t(`${area}.size`)
  }
  if (error instanceof FeedError && error.reason === 'format') {
    return t(`${area}.format`)
  }
  return t(`${area}.failed`)
})

const summary = computed(() => {
  const data = sample.data.value
  if (!data || data.shown === undefined || data.empty) return ''
  if (data.total === undefined || data.total <= data.shown) {
    return t('discovery.distribution.contentSample.first', {
      shown: number(data.shown),
    })
  }
  return t('discovery.distribution.contentSample.firstOf', {
    shown: number(data.shown),
    total: number(data.total),
  })
})
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="sample-heading">
    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div>
        <h2 id="sample-heading" class="text-kpi">
          {{ t('discovery.distribution.live.title') }}
        </h2>
        <p class="text-body text-ink-muted">
          {{ t('discovery.distribution.contentSample.note') }}
        </p>
      </div>
      <Button
        size="sm"
        :loading="sample.isFetching.value"
        @click="sample.refetch()"
      >
        <template #leading>
          <RefreshCw class="size-4" aria-hidden="true" />
        </template>
        {{ t('discovery.distribution.contentSample.refresh') }}
      </Button>
    </div>
    <p
      v-if="sample.isPending.value"
      class="text-ink-muted motion-safe:animate-pulse"
      role="status"
    >
      {{ t('common.loading') }}
    </p>
    <Alert
      v-else-if="failure"
      tone="danger"
      :title="t('discovery.distribution.contentSample.errorTitle')"
    >
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p>{{ failure }}</p>
        <SmartLink
          :href="url"
          :class="['font-bold underline underline-offset-2', focusRing]"
        >
          {{ t('discovery.distribution.contentSample.fallback') }}
        </SmartLink>
      </div>
    </Alert>
    <p
      v-else-if="sample.data.value?.empty"
      class="text-ink-muted"
      role="status"
    >
      {{ t('discovery.distribution.contentSample.empty') }}
    </p>
    <template v-else-if="sample.data.value">
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p class="text-body-sm text-ink-muted">{{ summary }}</p>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <CopyButton
            variant="secondary"
            :value="sample.data.value.text"
            :label="t('discovery.distribution.live.copy')"
            :copied-label="t('discovery.distribution.copied')"
            :failed-label="t('discovery.distribution.copyFailed')"
          />
          <SmartLink
            :href="url"
            :class="[
              'text-ui font-bold underline underline-offset-2',
              focusRing,
            ]"
          >
            {{ t('discovery.distribution.contentSample.open') }}
          </SmartLink>
        </div>
      </div>
      <p v-if="sample.data.value.truncated" class="text-body-sm text-ink-muted">
        {{ t('discovery.distribution.contentSample.truncated') }}
      </p>
      <CodePanel
        :label="t('discovery.distribution.live.label')"
        hide-label
        :code="sample.data.value.display"
        :line-numbers="false"
        :copyable="false"
      />
    </template>
    <p class="text-body-sm text-ink-muted">
      {{ t('discovery.distribution.contentSample.request', { url }) }}
    </p>
  </section>
</template>
