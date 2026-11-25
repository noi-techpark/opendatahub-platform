<script setup lang="ts">
import { LayoutDashboard } from '@lucide/vue'
import {
  Alert,
  Button,
  EmptyState,
  InlineNotice,
  PageHeader,
} from '@odh/design-system'
import type { Options } from '@odh/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import DashboardDialogs from '../components/dashboard/DashboardDialogs.vue'
import DashboardGrid from '../components/dashboard/DashboardGrid.vue'
import EditToolbar from '../components/dashboard/EditToolbar.vue'
import SaveNotices from '../components/dashboard/SaveNotices.vue'
import { useDashboard } from '../composables/use-dashboard.ts'
import { useOverview } from '../composables/use-overview.ts'
import { useWidgetEnvironment } from '../composables/use-widget-environment.ts'
import { useAppContext } from '../context.ts'
import { defaultWidgets } from '../dashboard/defaults.ts'
import { hasAccess, hasOptions, manifestById } from '../dashboard/manifests.ts'
import { starterOptions } from '../dashboard/starters.ts'
import type { Breakpoint } from '../dashboard/types.ts'

const { t } = useMessages()
const { iam } = useAppContext()
const route = useRoute()
const router = useRouter()
const overview = useOverview()
const environment = useWidgetEnvironment()
const dash = useDashboard({
  iam,
  defaults: () =>
    defaultWidgets({
      newcomer: overview.isNewcomer.value,
      tools: overview.tools.value.length,
    }),
  context: () => ({ tools: overview.tools.value.length }),
})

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
    void dash.load().then(() => {
      if (route.query.pinned) say(t('dashboard.page.pinned'))
    })
  },
  { immediate: true },
)

function addWidget(id: string) {
  const manifest = manifestById(id)
  if (!manifest) return
  const placed = dash.add(id, starterOptions(manifest))
  catalogueOpen.value = false
  configureId.value = placed && hasOptions(manifest) ? placed : undefined
}

function applyOptions(options: Options) {
  if (configureId.value) dash.setOptions(configureId.value, options)
  configureId.value = undefined
}

async function save() {
  if (await dash.save()) say(t('dashboard.page.saved'))
}

async function reload() {
  await dash.load()
}

function reset() {
  dash.resetToDefault()
  resetOpen.value = false
}

function addFromEmpty() {
  if (!dash.editing) dash.startEdit()
  catalogueOpen.value = true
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
    }
  },
)
</script>

<template>
  <div class="flex flex-col gap-6">
    <template v-if="overview.signedIn.value">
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

      <EditToolbar
        v-if="dash.editing"
        :can-undo="dash.canUndo"
        :dirty="dash.dirty"
        :saving="dash.saving"
        :breakpoint="breakpoint"
        @add="catalogueOpen = true"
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

      <EmptyState v-else-if="dash.isEmpty">
        <template #icon><LayoutDashboard /></template>
        {{ t('dashboard.page.emptyText') }}
        <template #action>
          <span class="flex flex-wrap justify-center gap-3">
            <Button @click="addFromEmpty">{{
              t('dashboard.page.addWidget')
            }}</Button>
            <Button variant="secondary" @click="dash.startFromDefault()">{{
              t('dashboard.page.fromStandard')
            }}</Button>
          </span>
        </template>
      </EmptyState>

      <DashboardGrid
        v-else
        :widgets="dash.widgets"
        :editing="dash.editing"
        @breakpoint="(value) => (breakpoint = value)"
        @commit="dash.commitCells"
        @move="dash.moveWidget"
        @resize="dash.resizeWidget"
        @reorder="dash.reorderWidget"
        @set-width="dash.setWidth"
        @configure="(id) => (configureId = id)"
        @remove="dash.remove"
      />

      <DashboardDialogs
        v-model:catalogue="catalogueOpen"
        v-model:reset="resetOpen"
        :full="dash.full"
        :configuring="configuring"
        :leaving="leaveTarget !== undefined"
        @add="addWidget"
        @apply="applyOptions"
        @reset="reset"
        @keep-editing="leaveTarget = undefined"
        @leave="leave"
        @close-configure="configureId = undefined"
      />
    </template>
    <PageHeader
      v-else
      :title="t('console.overview.title')"
      :description="t('console.overview.signedOut')"
    />
  </div>
</template>
