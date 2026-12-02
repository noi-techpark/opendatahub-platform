<script setup lang="ts">
import { Lock } from '@lucide/vue'
import { Button, InlineNotice, SmartLink } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { mailtoHref } from '@opendatahub/ui-shell'
import { computed, onBeforeUnmount, ref, shallowRef, toRef, watch } from 'vue'
import type { MapFlyTarget } from 'opendatahub-vue-design/url-state/vue'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import { useMapWidgetUrl } from '../../composables/use-map-widget-url.ts'
import type { MapErrorEvent } from 'opendatahub-vue-design/map'
import type {
  MapElementState,
  MapReady,
} from '../../composables/use-map-widget-url.ts'
import { useTrustedElement } from '../../composables/use-trusted-element.ts'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'
import { useAppContext } from '../../context.ts'
import { loadWidget, WidgetLoadError } from '../../dashboard/loader.ts'
import type { WidgetLoadFailure } from '../../dashboard/loader.ts'
import { hasAccess, manifestById } from '../../dashboard/manifests.ts'
import type {
  PlacedWidget,
  WebcomponentManifest,
} from '../../dashboard/types.ts'
import { linkClass } from '../../ui/classes.ts'
import ConsoleWidget from './ConsoleWidget.vue'
import { widgetRenderers } from './renderers.ts'

const props = defineProps<{
  widget: Pick<PlacedWidget, 'type' | 'options' | 'store'>
  /** The id of the placed widget, for a widget that keeps its state in the dashboard's address; a preview has none. */
  linkId?: string
}>()

const { t } = useMessages()
const { config } = useAppContext()
const text = useManifestText()
const environment = useWidgetEnvironment()
const trusted = useTrustedElement()

type Element = HTMLElement & {
  config: unknown
  fetcher?: typeof fetch
} & Partial<MapFlyTarget>

const manifest = computed(() => manifestById(props.widget.type))
const title = computed(() => (manifest.value ? text.title(manifest.value) : ''))
const renderer = computed(() =>
  manifest.value?.renderer
    ? widgetRenderers[manifest.value.renderer]
    : undefined,
)
// A person's roles arrive after the page; until they do, a gated widget is neither shown nor refused.
const access = computed<'pending' | 'granted' | 'denied'>(() => {
  if (!manifest.value || !manifest.value.requiredRole) return 'granted'
  if (!environment.accessReady.value) return 'pending'
  return hasAccess(manifest.value, environment.holder.value)
    ? 'granted'
    : 'denied'
})
const unavailable = computed(
  () =>
    manifest.value?.source === 'webcomponent' && !!manifest.value.unavailable,
)
const allowed = computed(
  () => !!manifest.value && access.value === 'granted' && !unavailable.value,
)
const host = ref<HTMLElement>()
const state = ref<'loading' | 'ready' | 'error'>('loading')
// A file that ran without defining its element, or a tag something else defined, is not run again by this document.
const failure = ref<WidgetLoadFailure>('load')
let element: Element | undefined

// A map widget's state is in the dashboard's address, a prefix of its own id apart from the others.
const flyTarget = shallowRef<MapFlyTarget>()
const declared = manifestById(props.widget.type)
const mapUrl =
  props.linkId &&
  declared?.source === 'webcomponent' &&
  declared.addressState === 'map'
    ? useMapWidgetUrl(
        props.linkId,
        toRef(() => props.widget.options),
        flyTarget,
      )
    : undefined

const configFor = (current: WebcomponentManifest) => ({
  ...props.widget.options,
  ...mapUrl?.overrides.value,
  ...trusted.embedderOptions(current),
})

async function mountElement() {
  const current = manifest.value
  if (!current || current.source !== 'webcomponent' || !allowed.value) return
  if (!host.value) return
  state.value = 'loading'
  const defined = await loadWidget(current).catch((error: unknown) => {
    failure.value = error instanceof WidgetLoadError ? error.reason : 'load'
    return undefined
  })
  if (!defined) {
    state.value = 'error'
    return
  }
  if (!host.value) return
  element?.remove()
  element = undefined
  const created = document.createElement(current.tag)
  // The token goes only to the class the pinned files defined, never to one another script put in its place.
  if (
    customElements.get(current.tag) !== defined ||
    !(created instanceof defined)
  ) {
    failure.value = 'taken'
    state.value = 'error'
    return
  }
  element = created as Element
  element.setAttribute('lang', environment.lang.value)
  const fetcher = trusted.fetcherFor(current)
  if (fetcher) element.fetcher = fetcher
  element.config = configFor(current)
  if (mapUrl) {
    const mounted = element
    // An element of before the address was kept has no `flyTo`: it stays where it is.
    flyTarget.value = { flyTo: (target) => mounted.flyTo?.(target) }
    mounted.addEventListener('odh-map-state', (event) =>
      mapUrl.onState((event as CustomEvent<MapElementState>).detail),
    )
    // The element passes the map's `error` on with its `code`, which a stale `sel` needs to be dropped by replacing.
    mounted.addEventListener('odh-widget-ready', (event) =>
      mapUrl.onReady(
        (event as CustomEvent<MapReady | null>).detail ?? undefined,
      ),
    )
    mounted.addEventListener('odh-widget-error', (event) =>
      mapUrl.onError((event as CustomEvent<MapErrorEvent>).detail),
    )
  }
  host.value.replaceChildren(element)
  state.value = 'ready'
}

watch(
  () => [host.value, manifest.value?.id, allowed.value] as const,
  () => void mountElement(),
  { flush: 'post' },
)

function reconfigure() {
  const current = manifest.value
  if (element && current?.source === 'webcomponent')
    element.config = configFor(current)
}

watch(() => props.widget.options, reconfigure, { deep: true })

watch(() => mapUrl?.overrides.value, reconfigure)

watch(environment.lang, (lang) => element?.setAttribute('lang', lang))

const reloadPage = () => window.location.reload()

const failureBody = {
  load: 'dashboard.host.failedBody',
  undefined: 'dashboard.host.undefinedBody',
  taken: 'dashboard.host.takenBody',
} as const satisfies Record<WidgetLoadFailure, MessageKey>

onBeforeUnmount(() => {
  flyTarget.value = undefined
  element?.remove()
})

const requestHref = computed(() =>
  mailtoHref(
    config.helpEmail,
    t('dashboard.host.requestSubject', { title: title.value }),
  ),
)
</script>

<template>
  <div v-if="!manifest" class="flex h-full flex-col justify-center gap-2 p-4">
    <InlineNotice tone="sunken">{{ t('dashboard.host.gone') }}</InlineNotice>
  </div>

  <div
    v-else-if="unavailable"
    class="flex h-full flex-col justify-center gap-2 p-4"
    data-testid="widget-unavailable"
  >
    <InlineNotice tone="sunken">{{
      t('dashboard.host.unavailable')
    }}</InlineNotice>
  </div>

  <p
    v-else-if="access === 'pending'"
    class="text-body-sm text-ink-muted p-4"
    role="status"
  >
    {{ t('dashboard.host.loading', { title }) }}
  </p>

  <div
    v-else-if="access === 'denied'"
    class="flex h-full flex-col items-start justify-center gap-3 p-4"
    data-testid="access-revoked"
  >
    <span class="text-body flex items-center gap-2 font-bold">
      <Lock class="size-4" aria-hidden="true" />
      {{ t('dashboard.host.revokedTitle') }}
    </span>
    <p class="text-body-sm text-ink-muted">
      {{
        t('dashboard.host.revokedBody', {
          title,
          role: manifest.requiredRole ?? '',
        })
      }}
    </p>
    <SmartLink :href="requestHref" :class="[linkClass, 'text-body']">{{
      t('dashboard.host.requestAccess')
    }}</SmartLink>
  </div>

  <component :is="renderer" v-else-if="renderer" :widget="widget" />

  <ConsoleWidget
    v-else-if="manifest.source === 'console'"
    :type="manifest.id"
    :options="widget.options"
  />

  <div v-else class="relative h-full">
    <div ref="host" class="h-full" />
    <InlineNotice
      v-if="mapUrl?.overflow.value"
      tone="sunken"
      class="absolute inset-x-3 bottom-3 z-10"
    >
      {{ t('dashboard.host.urlOverflow') }}
    </InlineNotice>
    <div
      v-if="state === 'loading'"
      class="text-body-sm text-ink-muted absolute inset-0 flex items-center justify-center"
      role="status"
    >
      {{ t('dashboard.host.loading', { title }) }}
    </div>
    <div
      v-else-if="state === 'error'"
      class="bg-surface absolute inset-0 flex flex-col items-start justify-center gap-3 p-4"
      role="alert"
    >
      <p class="text-body font-bold">{{ t('dashboard.host.failedTitle') }}</p>
      <p class="text-body-sm text-ink-muted">
        {{ t(failureBody[failure]) }}
      </p>
      <Button v-if="failure === 'load'" size="sm" @click="mountElement">{{
        t('dashboard.host.retry')
      }}</Button>
      <Button v-else size="sm" @click="reloadPage">{{
        t('dashboard.host.reload')
      }}</Button>
    </div>
  </div>
</template>
