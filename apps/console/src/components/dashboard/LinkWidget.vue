<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import { Button } from 'opendatahub-vue-design'
import { linkHost, linkUrl } from '@opendatahub/widgets/core'
import type { Options } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, useId } from 'vue'

const props = defineProps<{ options: Options }>()

const { t } = useMessages()
const titleId = useId()

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const title = computed(
  () => text(props.options.title) || t('dashboard.widgets.link.title'),
)
const description = computed(() => text(props.options.description))
const label = computed(
  () => text(props.options.label) || t('dashboard.widgets.link.defaultLabel'),
)
const address = computed(() => text(props.options.url))
const href = computed(() => linkUrl(address.value))
const host = computed(() => linkHost(address.value))
const external = computed(() => !href.value?.startsWith('mailto:'))
const note = computed(() => {
  if (!address.value) return t('dashboard.widgets.link.notSet')
  return href.value ? undefined : t('dashboard.widgets.link.invalid')
})
</script>

<template>
  <section
    :aria-labelledby="titleId"
    class="rounded-control border-line bg-surface flex h-full min-h-0 overflow-hidden border px-3 py-2.5 text-center"
  >
    <div class="m-auto flex min-w-0 max-w-full flex-col items-center gap-1.5">
      <h3
        :id="titleId"
        class="text-body line-clamp-2 max-w-full break-words font-bold leading-tight"
      >
        {{ title }}
      </h3>
      <p
        v-if="description"
        class="text-body-sm text-ink-muted line-clamp-3 min-h-0 max-w-full whitespace-pre-line break-words"
      >
        {{ description }}
      </p>
      <p
        v-if="host"
        class="text-caption text-ink-muted max-w-full truncate"
        data-testid="link-host"
      >
        {{ host }}
      </p>
      <p v-if="note" class="text-caption text-ink-muted max-w-full break-words">
        {{ note }}
      </p>
      <Button
        size="sm"
        variant="primary"
        :href="href ?? undefined"
        :disabled="!href"
        :target="external ? '_blank' : undefined"
        class="mt-1 max-w-full"
      >
        <span class="truncate">{{ label }}</span>
        <template v-if="external" #trailing>
          <ArrowUpRight class="size-3.5 shrink-0" aria-hidden="true" />
        </template>
      </Button>
    </div>
  </section>
</template>
