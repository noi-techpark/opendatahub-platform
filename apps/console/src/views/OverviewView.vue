<script setup lang="ts">
import { LayoutDashboard } from '@lucide/vue'
import {
  Alert,
  Button,
  EmptyState,
  InlineNotice,
  PageHeader,
  SmartLink,
} from 'opendatahub-vue-design'
import type { Options } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AddWidgetRail from '../components/dashboard/AddWidgetRail.vue'
import AddWidgetTile from '../components/dashboard/AddWidgetTile.vue'
import DashboardDialogs from '../components/dashboard/DashboardDialogs.vue'
import StoreLinkGate from '../components/dashboard/StoreLinkGate.vue'
import PinSignedOut from '../components/dashboard/PinSignedOut.vue'
import DashboardGrid from '../components/dashboard/DashboardGrid.vue'
import type { Covered } from '../components/dashboard/DashboardGrid.vue'
import EditToolbar from '../components/dashboard/EditToolbar.vue'
import SaveNotices from '../components/dashboard/SaveNotices.vue'
import UndoToast from '../components/dashboard/UndoToast.vue'
import { useAddFlow } from '../composables/use-add-flow.ts'
import { useDashboard } from '../composables/use-dashboard.ts'
import { useDefaultWidgets } from '../composables/use-default-widgets.ts'
import { useManifestText } from '../composables/use-manifest-text.ts'
import { useLeaveGuard } from '../composables/use-leave-guard.ts'
import { useNotice } from '../composables/use-notice.ts'
import { usePinArrival } from '../composables/use-pin-arrival.ts'
import { usePinLink } from '../composables/use-pin-link.ts'
import { useRailSide } from '../composables/use-rail-side.ts'
import { underlinedLinkClass } from '../ui/classes.ts'
import { railEdge, railWidth } from '../ui/rail.ts'
import type { RailEdge } from '../ui/rail.ts'
import { useUndoShortcut } from '../composables/use-undo-shortcut.ts'
import { useWidgetUrlCleanup } from '../composables/use-widget-url-cleanup.ts'
import { useOverview } from '../composables/use-overview.ts'
import { useStarterOptions } from '../composables/use-starter-options.ts'
import { useStoreGate } from '../composables/use-store-gate.ts'
import { useWidgetEnvironment } from '../composables/use-widget-environment.ts'
import { useAppContext } from '../context.ts'
import { mapWidgetUrl } from './overview.url.ts'
import { hasAccess, isRisky, manifestById } from '../dashboard/manifests.ts'
import type { Breakpoint, Cell } from '../dashboard/types.ts'

const { t } = useMessages()
const { iam } = useAppContext()
const text = useManifestText()
const route = useRoute()
const overview = useOverview()
const environment = useWidgetEnvironment()
const dash = useDashboard({
  iam,
  defaults: useDefaultWidgets(),
  context: () => ({ databrowserOrigin: environment.toolOrigins.databrowser }),
})

useWidgetUrlCleanup(() => dash.widgets.map((widget) => widget.id), mapWidgetUrl)
const pin = usePinLink()
const starterOptions = useStarterOptions()
const flow = useAddFlow(dash, starterOptions)
usePinArrival(dash, flow, pin)
const { browseUrl } = useStoreGate()
const { notice, say } = useNotice()
const guard = useLeaveGuard(dash)
// A draft in the rail has its own form, which an undo of the dashboard would leave behind.
useUndoShortcut(dash, () => !flow.pending)
// The row holds the dashboard and, beside it, the rail: the room it leaves the grid decides where the rail goes, a phone aside.
const row = ref<HTMLElement>()
const side = useRailSide(row)
const highlightRisky = ref(false)
const added = ref('')
const announcement = ref('')

const railShown = computed(
  () => flow.open && (dash.editing || flow.problem !== undefined),
)
// The bottom sheet and the bar float over the dashboard's lower part, which must scroll clear of them.
const bottomClear = computed(() => {
  if (!railShown.value) return ''
  if (flow.minimized) return 'pb-24'
  return side.value === 'sheet' ? 'pb-[56dvh]' : ''
})
// A side sheet over the dashboard covers the end of the toolbar it stands at, so its buttons stand clear of it.
const edge = ref<RailEdge>('right')
const toolbarInset = ref<Record<string, string>>({})

const resetOpen = ref(false)
const configureId = ref<string>()
const breakpoint = ref<Breakpoint>('lg')

const configuring = computed(() =>
  dash.widgets.find((widget) => widget.id === configureId.value),
)
const risky = computed(() => dash.widgets.filter(isRisky).length)
const lost = computed(() => {
  if (!overview.accessReady.value) return 0
  return dash.widgets.filter((widget) => {
    const manifest = manifestById(widget.type)
    return manifest && !hasAccess(manifest, environment.holder.value)
  }).length
})

// A widget may need a role the person holds, so the first read waits for their roles.
const settled = computed(
  () =>
    overview.signedIn.value &&
    (overview.accessReady.value || overview.failed.value),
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

const grid = ref<InstanceType<typeof DashboardGrid>>()
const rail = ref<InstanceType<typeof AddWidgetRail>>()
const toolbar = ref<InstanceType<typeof EditToolbar>>()

/**
 * What covers the view while a widget is shown: the header and, stuck under it where the page
 * will be scrolled to, the toolbar; at the bottom, the sheet or the bar.
 */
function covered(id: string): Covered {
  // Asked when the widget has been put at its cell, which is where it is clear of the sheet or not.
  if (side.value === 'over') standSheet(id)
  const bar = toolbar.value?.$el as HTMLElement | undefined
  const header =
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        '--odh-header-height',
      ),
    ) || 65
  return {
    top: header + (bar?.offsetHeight ?? 0),
    bottom: rail.value?.covered() ?? 0,
  }
}

/**
 * Scrolls a widget to the middle of the part of the view that stays free, and outlines it once. A
 * side sheet stands at the edge the widget is clear of, and the toolbar's buttons keep clear of it.
 */
function show(id: string) {
  grid.value?.reveal(id, () => covered(id))
}

function standSheet(id: string) {
  const span = grid.value?.spanOf(id)
  edge.value = span ? railEdge(span, window.innerWidth) : 'right'
  const bar = (
    toolbar.value?.$el as HTMLElement | undefined
  )?.getBoundingClientRect()
  if (!bar) return
  const reach =
    edge.value === 'left'
      ? railWidth - bar.left
      : bar.right - (window.innerWidth - railWidth)
  const inset = `${Math.max(0, reach) + 16}px`
  toolbarInset.value =
    edge.value === 'left' ? { '--bar-pl': inset } : { '--bar-pr': inset }
}

// Every way a widget arrives ends here: it is in the dashboard, shown, and the panel is where focus goes.
watch(
  () => flow.pending?.id,
  async (id) => {
    const pending = flow.pending
    if (!id || !pending) return
    const title = pending.store?.ref.title || text.title(pending.manifest)
    await announce(t('dashboard.rail.placed', { title }))
    show(id)
    rail.value?.focusHeading()
  },
)

/** The live region says it again even when the words are the same as last time. */
async function announce(message: string) {
  announcement.value = ''
  await nextTick()
  announcement.value = message
}

// Closing without adding gives focus back to what opened the panel, or to Add widget.
let invoker: HTMLElement | null = null
let kept = false
watch(
  () => flow.open,
  async (open) => {
    if (open) {
      const active = document.activeElement
      invoker =
        active instanceof HTMLElement && active !== document.body
          ? active
          : null
      return
    }
    edge.value = 'right'
    if (kept) {
      kept = false
      return
    }
    await nextTick()
    if (invoker?.isConnected) invoker.focus()
    else toolbar.value?.focusAdd()
  },
)

function startAdding(at?: Cell) {
  // Add widget while a draft is open keeps the draft: it comes back to the front instead of being dropped.
  if (flow.pending) {
    flow.minimize(false)
    void nextTick(() => rail.value?.focusHeading())
    return
  }
  flow.start(at)
}

function keepAdded() {
  const id = flow.commit()
  const widget = dash.widgets.find((entry) => entry.id === id)
  const manifest = widget && manifestById(widget.type)
  if (!widget || !manifest) return
  kept = true
  added.value = t('dashboard.rail.added', {
    title: widget.store?.title || text.named(manifest, widget),
  })
  void announce(added.value)
  void nextTick(() => {
    show(widget.id)
    grid.value?.focusWidget(widget.id)
  })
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

watch(
  () => dash.editing,
  (editing) => {
    if (!editing) {
      configureId.value = undefined
      highlightRisky.value = false
      added.value = ''
    }
  },
)
</script>

<template>
  <div class="flex flex-col gap-6">
    <StoreLinkGate
      :flow="flow"
      :dash="dash"
      :signed-in="overview.present.value"
    >
      <template v-if="overview.present.value">
        <div
          ref="row"
          data-tour="console-dashboard"
          class="flex items-start gap-6"
        >
          <div :class="['flex min-w-0 flex-1 flex-col gap-6', bottomClear]">
            <PageHeader
              :title="
                overview.firstName.value
                  ? t('console.overview.welcome', {
                      name: overview.firstName.value,
                    })
                  : '\u00A0'
              "
            >
              <template #actions>
                <Button
                  v-if="!dash.editing && dash.status === 'ready'"
                  variant="secondary"
                  data-tour="dashboard-customise"
                  @click="dash.startEdit()"
                >
                  {{ t('dashboard.page.customise') }}
                </Button>
              </template>
            </PageHeader>

            <SmartLink
              v-if="overview.isNewcomer.value"
              href="/first-access"
              :class="[underlinedLinkClass, 'text-body self-start']"
              >{{ t('console.overview.firstAccess') }}</SmartLink
            >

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

            <div class="flex flex-col gap-6">
              <EditToolbar
                v-if="dash.editing"
                ref="toolbar"
                v-model:highlight="highlightRisky"
                :style="
                  railShown && !flow.minimized && side === 'over'
                    ? toolbarInset
                    : undefined
                "
                :can-undo="dash.canUndo && !flow.pending"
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
                <Button
                  size="sm"
                  class="mt-3"
                  @click="dash.startFromDefault()"
                  >{{ t('dashboard.page.startAgain') }}</Button
                >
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
                    <Button
                      variant="secondary"
                      @click="dash.startFromDefault()"
                      >{{ t('dashboard.page.fromStandard') }}</Button
                    >
                  </span>
                </template>
              </EmptyState>

              <template v-else>
                <DashboardGrid
                  ref="grid"
                  :widgets="dash.widgets"
                  :editing="dash.editing"
                  :pending-id="flow.pending?.id"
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
          </div>
          <AddWidgetRail
            v-if="railShown"
            ref="rail"
            :flow="flow"
            :widgets="dash.widgets"
            :full="dash.full"
            :side="side"
            :edge="edge"
            :facts="pin.facts"
            @show="show"
            @commit="keepAdded"
          />
        </div>

        <UndoToast
          v-if="added && flow.canUndoAdded && !flow.open"
          :message="added"
          :action-label="t('dashboard.rail.undo')"
          @action="flow.undoAdded()"
          @dismiss="added = ''"
        />
        <p class="sr-only" role="status" data-testid="rail-announcement">
          {{ announcement }}
        </p>

        <DashboardDialogs
          v-model:reset="resetOpen"
          :configuring="configuring"
          :leaving="guard.leaving.value"
          @apply="applyOptions"
          @reset="reset"
          @keep-editing="guard.stay()"
          @leave="guard.leave()"
          @close-configure="configureId = undefined"
        />
      </template>
      <PinSignedOut v-else-if="route.path === '/pin'" :pin="pin" />
      <PageHeader
        v-else
        :title="t('console.overview.title')"
        :description="t('console.overview.signedOut')"
      />
    </StoreLinkGate>
  </div>
</template>
