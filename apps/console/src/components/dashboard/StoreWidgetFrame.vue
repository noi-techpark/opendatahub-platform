<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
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
  tag: string
  scripts: StoreScript[]
  attributes: Attributes
  lang: string
  /** The frame's accessible name. */
  title: string
}>()

const emit = defineEmits<{
  mounted: []
  failed: [reason: 'load' | 'undefined']
  /** The height of the widget's content, as the host page measures it. */
  size: [height: number]
}>()

const frame = ref<HTMLIFrameElement>()
const src = frameSource(props.hostUrl, window.location.origin)
let ready = false

// The sandbox gives the frame an opaque origin, which no target origin names; what is sent is the
// widget's options only, and messages are taken from this frame's window and nothing else.
function post(message: ConsoleMessage) {
  frame.value?.contentWindow?.postMessage(message, '*')
}

function mount() {
  post({
    source: 'opendatahub-console',
    type: 'mount',
    tag: props.tag,
    scripts: props.scripts.map((script) => ({ ...script })),
    attributes: { ...props.attributes },
    lang: props.lang,
  })
}

function onMessage(event: MessageEvent) {
  if (!frame.value || event.source !== frame.value.contentWindow) return
  const message = hostMessageOf(event.data)
  if (!message) return
  switch (message.type) {
    case 'ready':
      ready = true
      mount()
      break
    case 'mounted':
      emit('mounted')
      break
    case 'error':
      emit('failed', message.reason)
      break
    case 'size':
      emit('size', message.height)
      break
    case 'open': {
      const url = openableUrl(message.url)
      if (url) window.open(url, '_blank', 'noopener,noreferrer')
      break
    }
  }
}

watch(
  () => [props.attributes, props.lang] as const,
  () => {
    if (!ready) return
    post({
      source: 'opendatahub-console',
      type: 'attributes',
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
  <iframe
    ref="frame"
    :src="src"
    :title="title"
    sandbox="allow-scripts"
    referrerpolicy="no-referrer"
    loading="lazy"
    class="block h-full w-full border-0"
    data-testid="store-widget-frame"
  />
</template>
