<script setup lang="ts">
import { Button, SmartLink } from 'opendatahub-vue-design'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import ErrorNotice from '../ErrorNotice.vue'
import { useOverview } from '../../composables/use-overview.ts'
import { descriptionOf } from '../../format/description.ts'
import { wordmarkOf } from '../../format/wordmark.ts'
import { underlinedLinkClass } from '../../ui/classes.ts'

const { t } = useMessages()
const locale = useLocale()
const overview = useOverview()

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}
</script>

<template>
  <div class="p-3">
    <ErrorNotice
      v-if="overview.failed.value"
      :message="t('console.overview.loadFailed')"
      @retry="overview.reload"
    />
    <ul
      v-else-if="overview.tools.value.length > 0"
      class="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(15rem,1fr))]"
    >
      <li
        v-for="tool in overview.tools.value"
        :key="tool.id"
        class="rounded-control border-line flex flex-col gap-2.5 border p-3"
      >
        <span
          class="border-primary text-eyebrow inline-block w-fit border-2 px-2 py-1 uppercase leading-none"
        >
          <span
            v-for="line in wordmarkOf(tool.label)"
            :key="line"
            class="block"
            >{{ line }}</span
          >
        </span>
        <p class="text-body-sm text-ink-muted">
          {{
            descriptionOf(tool.description, locale.current.value) ??
            hostOf(tool.url)
          }}
        </p>
        <div class="mt-auto flex justify-end">
          <Button
            size="sm"
            :href="tool.url"
            :aria-label="`${t('console.overview.tools.open')} ${tool.label}`"
          >
            {{ t('console.overview.tools.open') }} ↗
          </Button>
        </div>
      </li>
    </ul>
    <p v-else-if="overview.toolsReady.value" class="text-body text-ink-muted">
      {{ t('console.overview.tools.empty') }}
    </p>
    <p v-else class="text-ink-muted" role="status">
      {{ t('common.loading') }}
    </p>
    <!-- A person without a role may still have open tools; the way to more access is for them too. -->
    <SmartLink
      v-if="overview.isNewcomer.value"
      href="/first-access"
      :class="[underlinedLinkClass, 'text-body mt-3 inline-block']"
      >{{ t('console.overview.tools.firstAccess') }}</SmartLink
    >
  </div>
</template>
