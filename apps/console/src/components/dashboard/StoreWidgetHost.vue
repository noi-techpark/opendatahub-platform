<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { normalizeOptions } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import type { MessageKey } from '@opendatahub/i18n'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useStoreLookup } from '../../composables/use-store-lookup.ts'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'
import { loadStoreScripts, WidgetLoadError } from '../../dashboard/loader.ts'
import { trustedElementTags } from '../../dashboard/manifests.ts'
import type { StoreWidget } from '../../dashboard/store-api.ts'
import { attributesOf } from '../../dashboard/store-options.ts'
import type { PlacedWidget } from '../../dashboard/types.ts'
import StoreGateNotice from './StoreGateNotice.vue'
import StoreWidgetFrame from './StoreWidgetFrame.vue'

const props = defineProps<{
  widget: Pick<PlacedWidget, 'options' | 'store'>
}>()

const { t } = useMessages()
const store = useStoreLookup()
const gate = store.gate.state
const environment = useWidgetEnvironment()

type State =
  | { name: 'loading' }
  | { name: 'ready'; widget: StoreWidget }
  | { name: 'failed'; reason: string }
  | { name: 'changed' }
  | { name: 'blocked'; reason?: string }

const state = shallowRef<State>({ name: 'loading' })
const stored = computed(() => props.widget.store)
const title = computed(() => stored.value?.title || stored.value?.tag || '')

// Trust was given to the files the person saw: a version whose hashes differ now is not run.
const sameFiles = (a: string[], b: string[]) =>
  a.length === b.length && a.every((hash, index) => hash === b[index])

async function resolve() {
  const wanted = stored.value
  if (!wanted || gate.value !== 'on') return
  state.value = { name: 'loading' }
  const result = await store.lookup(wanted.id, wanted.version)
  if (!result.ok && result.failure === 'blocked') {
    state.value = { name: 'blocked', reason: result.reason }
  } else if (!result.ok) {
    state.value = { name: 'failed', reason: result.failure }
  } else if (!sameFiles(result.widget.ref.integrity, wanted.integrity)) {
    state.value = { name: 'changed' }
  } else {
    state.value = { name: 'ready', widget: result.widget }
  }
}

watch(() => [stored.value?.id, stored.value?.version, gate.value], resolve, {
  immediate: true,
})

const attributes = computed(() => {
  if (state.value.name !== 'ready') return {}
  const list = state.value.widget.options
  return attributesOf(
    list,
    normalizeOptions(list.schema, props.widget.options).options,
  )
})

const failure = (reason: string) =>
  t(`dashboard.store.failures.${reason}` as MessageKey)

// The page itself runs the scripts only with `dom` isolation, which production refuses.
const domHost = ref<HTMLElement>()
let element: HTMLElement | undefined

async function mountInPage(widget: StoreWidget) {
  try {
    await loadStoreScripts(widget.ref.tag, widget.scripts, trustedElementTags)
  } catch (error) {
    const reason = !(error instanceof WidgetLoadError)
      ? 'load'
      : error.reason === 'taken'
        ? 'trusted'
        : error.reason
    state.value = { name: 'failed', reason }
    return
  }
  element?.remove()
  element = document.createElement(widget.ref.tag)
  applyAttributes()
  domHost.value?.replaceChildren(element)
}

function applyAttributes() {
  if (!element) return
  for (const [name, value] of Object.entries(attributes.value)) {
    if (value === null) element.removeAttribute(name)
    else element.setAttribute(name, value)
  }
  element.setAttribute('lang', environment.lang.value)
}

watch(
  () => [domHost.value, state.value] as const,
  ([host, current]) => {
    if (host && current.name === 'ready') void mountInPage(current.widget)
  },
  { flush: 'post' },
)
watch([attributes, environment.lang], applyAttributes, { deep: true })
onBeforeUnmount(() => element?.remove())
</script>

<template>
  <div class="flex h-full flex-col" data-testid="store-widget">
    <StoreGateNotice
      v-if="gate !== 'on'"
      class="flex-1 justify-center p-4"
      :state="gate"
      subject="widget"
      @retry="store.gate.retry"
    />

    <p v-else-if="!widget.store" class="text-body-sm text-ink-muted p-4">
      {{ t('dashboard.store.goneBody') }}
    </p>

    <p
      v-else-if="state.name === 'loading'"
      class="text-body-sm text-ink-muted p-4"
      role="status"
    >
      {{ t('dashboard.store.loading', { title }) }}
    </p>

    <div
      v-else-if="state.name === 'blocked'"
      class="flex flex-1 flex-col items-start justify-center gap-3 p-4"
      role="alert"
      data-testid="store-blocked"
    >
      <p class="text-body font-bold">
        {{ t('dashboard.store.blockedTitle') }}
      </p>
      <p class="text-body-sm text-ink-muted">
        {{ t('dashboard.store.failures.blocked') }}
      </p>
      <p
        v-if="state.reason"
        class="text-body-sm text-ink-muted [overflow-wrap:anywhere]"
      >
        {{ t('dashboard.store.blockedReason', { reason: state.reason }) }}
      </p>
    </div>

    <div
      v-else-if="state.name === 'changed' || state.name === 'failed'"
      class="flex flex-1 flex-col items-start justify-center gap-3 p-4"
      role="alert"
    >
      <p class="text-body font-bold">
        {{
          state.name === 'changed'
            ? t('dashboard.store.changedTitle')
            : t('dashboard.store.failedTitle')
        }}
      </p>
      <p class="text-body-sm text-ink-muted">
        {{
          state.name === 'changed'
            ? t('dashboard.store.changedBody', {
                version: widget.store.version,
              })
            : failure(state.reason)
        }}
      </p>
      <Button v-if="state.name === 'failed'" size="sm" @click="resolve">{{
        t('dashboard.store.retry')
      }}</Button>
    </div>

    <div
      v-else-if="store.settings?.isolation === 'dom'"
      ref="domHost"
      class="min-h-0 flex-1"
    />

    <StoreWidgetFrame
      v-else-if="store.settings"
      class="min-h-0 flex-1"
      :host-url="store.settings.hostUrl"
      :component-id="state.widget.ref.id"
      :tag="state.widget.ref.tag"
      :scripts="state.widget.scripts"
      :attributes="attributes"
      :lang="environment.lang.value"
      :title="t('dashboard.store.frameTitle', { title })"
      @failed="(reason) => (state = { name: 'failed', reason })"
    />
  </div>
</template>
