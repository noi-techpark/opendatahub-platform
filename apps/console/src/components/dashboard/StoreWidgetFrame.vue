<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { hasComponentOrigins, storeFrameUrl } from '@opendatahub/config'
import { onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import type { StoreScript } from '../../dashboard/store-api.ts'
import {
  frameSource,
  hostMessageOf,
  openableUrl,
} from '../../widget-host/messages.ts'
import type { Attributes, ConsoleMessage } from '../../widget-host/protocol.ts'

const props = defineProps<{
  /** The page that runs the widget: `OPENDATAHUB_STORE_WIDGET_HOST`. */
  hostUrl: string
  /** The store component's uuid, which names its own origin under a wildcard host. */
  componentId: string
  tag: string
  scripts: StoreScript[]
  attributes: Attributes
  lang: string
  /** The frame's accessible name. */
  title: string
}>()

const emit = defineEmits<{
  /** `navigated`: the frame left the host page, and the console stopped talking to it. */
  failed: [reason: 'load' | 'undefined' | 'navigated']
}>()

const { t } = useMessages()
const frame = ref<HTMLIFrameElement>()
const titleId = useId()
const hostPage = storeFrameUrl(props.hostUrl, props.componentId)
const src = frameSource(hostPage, window.location.origin)
// On a host of the component's own the frame keeps its origin, and messages are pinned to it both
// ways; on a shared host it gets an opaque origin, which no target origin names.
const frameOrigin = hasComponentOrigins(props.hostUrl)
  ? new URL(hostPage).origin
  : undefined
const sandbox = frameOrigin
  ? 'allow-scripts allow-same-origin'
  : 'allow-scripts'
// One per mount: the host page returns it on every message after `mount`, which a document the
// frame was navigated to does not know.
const nonce = crypto.randomUUID()
let mountSent = false
let loads = 0
let lost = false
/** The link the widget asked to open, while the person has not answered. */
const asking = shallowRef<URL>()

// What is sent is the widget's options only, and only while the frame still shows the host page.
function post(message: ConsoleMessage) {
  if (lost) return
  frame.value?.contentWindow?.postMessage(message, frameOrigin ?? '*')
}

function mount() {
  mountSent = true
  post({
    source: 'opendatahub-console',
    type: 'mount',
    nonce,
    tag: props.tag,
    scripts: props.scripts.map((script) => ({ ...script })),
    attributes: { ...props.attributes },
    lang: props.lang,
  })
}

// The host page is the frame's first document; a second one is a page the widget navigated to.
function onLoad() {
  loads += 1
  if (loads > 1 && !lost) {
    lost = true
    asking.value = undefined
    emit('failed', 'navigated')
  }
}

function ask(url: string) {
  const target = openableUrl(url)
  if (target && !asking.value) asking.value = target
}

function onMessage(event: MessageEvent) {
  const framed = frame.value?.contentWindow
  if (lost || !framed || event.source !== framed) return
  if (frameOrigin && event.origin !== frameOrigin) return
  const message = hostMessageOf(event.data)
  if (!message) return
  if (message.type === 'ready') {
    if (!mountSent) mount()
    return
  }
  if (!mountSent || message.nonce !== nonce) return
  if (message.type === 'error') emit('failed', message.reason)
  else ask(message.url)
}

function openAsked() {
  const target = asking.value
  asking.value = undefined
  if (target) window.open(target.href, '_blank', 'noopener,noreferrer')
}

watch(
  () => [props.attributes, props.lang] as const,
  () => {
    if (!mountSent) return
    post({
      source: 'opendatahub-console',
      type: 'attributes',
      nonce,
      attributes: { ...props.attributes },
      lang: props.lang,
    })
  },
  { deep: true },
)

onMounted(() => window.addEventListener('message', onMessage))
onBeforeUnmount(() => window.removeEventListener('message', onMessage))
</script>

<template>
  <div class="relative min-h-0">
    <iframe
      ref="frame"
      :src="src"
      :title="title"
      :sandbox="sandbox"
      referrerpolicy="no-referrer"
      loading="lazy"
      class="block h-full w-full border-0"
      data-testid="store-widget-frame"
      @load="onLoad"
    />
    <div
      v-if="asking"
      role="alertdialog"
      :aria-labelledby="titleId"
      class="bg-surface absolute inset-0 flex flex-col items-start justify-center gap-3 p-4"
      data-testid="store-open"
    >
      <p :id="titleId" class="text-body font-bold">
        {{ t('dashboard.store.open.title') }}
      </p>
      <p class="text-body-sm text-ink-muted [overflow-wrap:anywhere]">
        {{ t('dashboard.store.open.body', { host: asking.host }) }}
      </p>
      <div class="flex flex-wrap gap-2">
        <Button size="sm" @click="openAsked">{{
          t('dashboard.store.open.confirm')
        }}</Button>
        <Button size="sm" variant="ghost" @click="asking = undefined">{{
          t('dashboard.store.open.cancel')
        }}</Button>
      </div>
    </div>
  </div>
</template>
