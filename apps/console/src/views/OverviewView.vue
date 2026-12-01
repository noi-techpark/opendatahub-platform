<script setup lang="ts">
import { LayoutDashboard } from '@lucide/vue'
import {
  Alert,
  Button,
  EmptyState,
  InlineNotice,
  PageHeader,
  useMediaQuery,
} from 'opendatahub-vue-design'
import type { Options } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import AddWidgetRail from '../components/dashboard/AddWidgetRail.vue'
import AddWidgetTile from '../components/dashboard/AddWidgetTile.vue'
import DashboardDialogs from '../components/dashboard/DashboardDialogs.vue'
import StoreConfirm from '../components/dashboard/StoreConfirm.vue'
import StoreRefused from '../components/dashboard/StoreRefused.vue'
import PinSignedOut from '../components/dashboard/PinSignedOut.vue'
import DashboardGrid from '../components/dashboard/DashboardGrid.vue'
import EditToolbar from '../components/dashboard/EditToolbar.vue'
import SaveNotices from '../components/dashboard/SaveNotices.vue'
import { useAddFlow } from '../composables/use-add-flow.ts'
import { useDashboard } from '../composables/use-dashboard.ts'
import { useManifestText } from '../composables/use-manifest-text.ts'
import { useStoreRequest } from '../composables/use-store-request.ts'
import { useWidgetUrlCleanup } from '../composables/use-widget-url-cleanup.ts'
import { usePinPreset } from '../composables/use-pin-preset.ts'
import { useOverview } from '../composables/use-overview.ts'
import { useStarterOptions } from '../composables/use-starter-options.ts'
import { useWidgetEnvironment } from '../composables/use-widget-environment.ts'
import { useAppContext } from '../context.ts'
import { defaultWidgets } from '../dashboard/defaults.ts'
import { mapWidgetUrl } from './overview.url.ts'
import { hasAccess, manifestById } from '../dashboard/manifests.ts'
import { isStoreWidget } from '../dashboard/store-ref.ts'
import type { Breakpoint, Cell } from '../dashboard/types.ts'

const { t } = useMessages()
const { iam, config } = useAppContext()
const text = useManifestText()
const route = useRoute()
const router = useRouter()
const overview = useOverview()
const environment = useWidgetEnvironment()
const dash = useDashboard({
  iam,
  defaults: () =>
    defaultWidgets({
      tools: overview.tools.value.length,
      databrowserOrigin: environment.toolOrigins.databrowser,
    }),
  context: () => ({
    tools: overview.tools.value.length,
    databrowserOrigin: environment.toolOrigins.databrowser,
  }),
})

useWidgetUrlCleanup(() => dash.widgets.map((widget) => widget.id), mapWidgetUrl)
const pin = usePinPreset(dash)
const starterOptions = useStarterOptions()
const flow = useAddFlow(dash, starterOptions)
const storeRequest = useStoreRequest(flow)
const storeState = storeRequest.state
const storeSettings = config.storeWidgets
const browseUrl = storeSettings?.storeUrl
// Beside the grid where there is room for both; a sheet over the lower half otherwise.
const docked = useMediaQuery('(min-width: 1024px)')
const highlightRisky = ref(false)
const added = ref('')

const catalogueOpen = ref(false)
const resetOpen = ref(false)
const configureId = ref<string>()
const leaveTarget = ref<string>()
const breakpoint = ref<Breakpoint>('lg')
const notice = ref('')
let noticeTimer: ReturnType<typeof setTimeout> | undefined

const configuring = computed(() =>
  dash.widgets.find((widget) => widget.id === configureId.value),
)
const risky = computed(() => dash.widgets.filter(isStoreWidget).length)
const lost = computed(() => {
  if (!overview.accessReady.value) return 0
  return dash.widgets.filter((widget) => {
    const manifest = manifestById(widget.type)
    return manifest && !hasAccess(manifest, environment.holder.value)
  }).length
})

function say(text: string) {
  notice.value = text
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = ''), 6000)
}

// The standard dashboard depends on the person's roles, so the first read waits for them.
const settled = computed(
  () =>
    overview.signedIn.value &&
    (overview.accessReady.value || overview.failed.value) &&
    (overview.toolsReady.value || overview.failed.value),
)
let started = false
watch(
  settled,
  (ready) => {
    if (!ready || started) return
    started = true
    void dash.load()
  },
  { immediate: true },
)

// The pin link is answered once the dashboard has been read: it may be full, or damaged.
watch(
  [() => pin.captured, () => dash.status],
  ([captured, status]) => {
    if (!captured || pin.open || status === 'loading') return
    pin.begin()
    catalogueOpen.value = true
    if (status === 'ready' && pin.pin && pin.allowed && !dash.editing) {
      dash.startEdit()
    }
  },
  { immediate: true },
)

function addPin() {
  if (!pin.pin || !pin.manifest) return
  const placed = dash.add(pin.manifest.id, pin.options, {
    pinned: {
      tool: pin.pin.tool,
      kind: pin.pin.kind,
      at: new Date().toISOString(),
    },
  })
  if (placed) say(t('dashboard.page.pinAdded'))
  closePin()
}

function closePin() {
  pin.finish()
  catalogueOpen.value = false
}

function cancelPin() {
  closePin()
  if (!dash.dirty) dash.cancel()
}

// Closing the drawer on a pin answers it with "no".
watch(catalogueOpen, (open) => {
  if (!open && pin.open) cancelPin()
})

function browsePinInRail() {
  pin.finish()
  catalogueOpen.value = false
  flow.start()
}

const grid = ref<InstanceType<typeof DashboardGrid>>()

/** Centres a widget in the part of the page the rail does not cover. */
function show(id: string) {
  grid.value?.reveal(id)
}

function startAdding(at?: Cell) {
  flow.start(at)
}

function keepAdded() {
  const id = flow.commit()
  const widget = dash.widgets.find((entry) => entry.id === id)
  const manifest = widget && manifestById(widget.type)
  if (!widget || !manifest) return
  added.value = t('dashboard.rail.added', {
    title: widget.store?.title || text.title(manifest),
  })
}

function continueStore() {
  const id = storeRequest.accept()
  if (id) show(id)
}

function applyOptions(options: Options) {
  if (configureId.value) dash.setOptions(configureId.value, options)
  configureId.value = undefined
}

async function save() {
  if (flow.pending) keepAdded()
  if (await dash.save()) say(t('dashboard.page.saved'))
}

async function reload() {
  await dash.load()
}

function reset() {
  dash.resetToDefault()
  resetOpen.value = false
}

onBeforeRouteLeave((to) => {
  if (!dash.dirty) return true
  leaveTarget.value = to.fullPath
  return false
})

function leave() {
  const target = leaveTarget.value
  dash.cancel()
  leaveTarget.value = undefined
  if (target) void router.push(target)
}

function onKeydown(event: KeyboardEvent) {
  const field =
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLTextAreaElement
  if (
    dash.editing &&
    !field &&
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === 'z'
  ) {
    event.preventDefault()
    dash.undo()
  }
}

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (dash.dirty) event.preventDefault()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('beforeunload', onBeforeUnload)
})
onBeforeUnmount(() => {
  clearTimeout(noticeTimer)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', onBeforeUnload)
})

watch(
  () => dash.editing,
  (editing) => {
    if (!editing) {
      catalogueOpen.value = false
      configureId.value = undefined
      highlightRisky.value = false
      added.value = ''
    }
  },
)
</script>

<template>
  <div class="flex flex-col gap-6">
    <StoreRefused
      v-if="overview.signedIn.value && storeState.name === 'refused'"
      @dashboard="storeRequest.leave()"
    />
    <template v-else-if="overview.signedIn.value">
      <PageHeader
        :title="
          t('console.overview.welcome', { name: overview.firstName.value })
        "
      >
        <template #actions>
          <Button
            v-if="!dash.editing && dash.status === 'ready'"
            variant="secondary"
            @click="dash.startEdit()"
          >
            {{ t('dashboard.page.customise') }}
          </Button>
        </template>
      </PageHeader>

      <Alert v-if="notice" tone="success">{{ notice }}</Alert>

      <InlineNotice
        v-if="
          dash.status === 'ready' &&
          dash.usingDefault &&
          !dash.editing &&
          !dash.isEmpty
        "
        :action-label="t('dashboard.page.standardNoticeAction')"
        @action="dash.startEdit()"
      >
        {{ t('dashboard.page.standardNotice') }}
      </InlineNotice>

      <InlineNotice
        v-if="dash.status === 'ready' && lost > 0 && !dash.editing"
        :action-label="t('dashboard.page.standardNoticeAction')"
        tone="sunken"
        @action="dash.startEdit()"
      >
        {{
          lost === 1
            ? t('dashboard.page.lostAccessOne')
            : t('dashboard.page.lostAccessMany', { count: lost })
        }}
      </InlineNotice>

      <div
        :class="
          flow.open && dash.editing && docked ? 'flex items-start gap-6' : ''
        "
      >
        <div class="flex min-w-0 flex-1 flex-col gap-6">
          <EditToolbar
            v-if="dash.editing"
            v-model:highlight="highlightRisky"
            :can-undo="dash.canUndo"
            :dirty="dash.dirty"
            :saving="dash.saving"
            :breakpoint="breakpoint"
            :browse-url="browseUrl"
            :risky="risky"
            @add="startAdding()"
            @undo="dash.undo()"
            @reset="resetOpen = true"
            @cancel="dash.cancel()"
            @save="save"
          />

          <InlineNotice
            v-if="added && flow.canUndoAdded"
            :action-label="t('dashboard.rail.undo')"
            @action="flow.undoAdded()"
          >
            {{ added }}
          </InlineNotice>

          <SaveNotices
            :failure="dash.failure"
            :over="dash.over"
            @reload="reload"
            @keep-mine="dash.keepMine()"
            @retry="save"
          />

          <p
            v-if="dash.status === 'loading'"
            role="status"
            class="text-body text-ink-muted py-10 text-center"
          >
            {{ t('dashboard.page.loading') }}
          </p>
          <Alert
            v-else-if="dash.status === 'error'"
            tone="danger"
            :title="t('dashboard.page.loadFailed')"
          >
            <Button size="sm" class="mt-3" @click="dash.load()">{{
              t('dashboard.page.retry')
            }}</Button>
          </Alert>
          <Alert
            v-else-if="dash.status === 'unreadable'"
            tone="warning"
            :title="t('dashboard.page.unreadable')"
          >
            <p>{{ t('dashboard.page.unreadableBody') }}</p>
            <Button size="sm" class="mt-3" @click="dash.startFromDefault()">{{
              t('dashboard.page.startAgain')
            }}</Button>
          </Alert>

          <Alert
            v-else-if="dash.status === 'unsupported'"
            tone="warning"
            :title="t('dashboard.page.unsupported')"
          >
            {{ t('dashboard.page.unsupportedBody') }}
          </Alert>

          <EmptyState v-else-if="dash.isEmpty && !flow.open">
            <template #icon><LayoutDashboard /></template>
            {{ t('dashboard.page.emptyText') }}
            <template #action>
              <span class="flex flex-wrap justify-center gap-3">
                <Button @click="startAdding()">{{
                  t('dashboard.page.addWidget')
                }}</Button>
                <Button variant="secondary" @click="dash.startFromDefault()">{{
                  t('dashboard.page.fromStandard')
                }}</Button>
              </span>
            </template>
          </EmptyState>

          <template v-else>
            <DashboardGrid
              ref="grid"
              :widgets="dash.widgets"
              :editing="dash.editing"
              :pending-id="flow.pending?.id"
              :hold-breakpoint="flow.open && docked"
              :offer-slots="!flow.pending"
              :highlight-risky="highlightRisky && dash.editing"
              @breakpoint="(value) => (breakpoint = value)"
              @commit="dash.commitCells"
              @move="dash.moveWidget"
              @resize="dash.resizeWidget"
              @reorder="dash.reorderWidget"
              @set-width="dash.setWidth"
              @configure="(id) => (configureId = id)"
              @remove="dash.remove"
              @add-here="startAdding"
            />
            <AddWidgetTile
              v-if="dash.editing && !flow.pending"
              @add="startAdding()"
            />
          </template>
        </div>

        <AddWidgetRail
          v-if="flow.open && dash.editing"
          :flow="flow"
          :widgets="dash.widgets"
          :full="dash.full"
          :docked="docked"
          :browse-url="browseUrl"
          @show="show"
          @commit="keepAdded"
        />
      </div>

      <DashboardDialogs
        v-model:catalogue="catalogueOpen"
        v-model:reset="resetOpen"
        :dash="dash"
        :pin="pin"
        :configuring="configuring"
        :leaving="leaveTarget !== undefined"
        @add-pin="addPin"
        @browse-pin="browsePinInRail"
        @cancel-pin="cancelPin"
        @apply="applyOptions"
        @reset="reset"
        @keep-editing="leaveTarget = undefined"
        @leave="leave"
        @close-configure="configureId = undefined"
      />

      <StoreConfirm
        v-if="storeSettings"
        :state="storeState"
        :settings="storeSettings"
        :ready="dash.status === 'ready'"
        @continue="continueStore"
        @cancel="storeRequest.leave()"
      />
    </template>
    <PinSignedOut v-else-if="route.path === '/pin'" :pin="pin" />
    <PageHeader
      v-else
      :title="t('console.overview.title')"
      :description="t('console.overview.signedOut')"
    />
  </div>
</template>
