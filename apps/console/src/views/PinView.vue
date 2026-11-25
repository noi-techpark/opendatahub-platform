<script setup lang="ts">
import {
  Alert,
  Button,
  container,
  FactList,
  FormField,
  InlineNotice,
  PageHeader,
  SaveFailedNotice,
  Tag,
  TextInput,
} from '@odh/design-system'
import type { MessageKey } from '@opendatahub/i18n'
import { useSession } from '@opendatahub/auth/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { MAX_PAYLOAD_CHARS, pinKinds } from '@opendatahub/pin'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import WidgetHost from '../components/dashboard/WidgetHost.vue'
import { useDashboard } from '../composables/use-dashboard.ts'
import { useManifestText } from '../composables/use-manifest-text.ts'
import { useOptionText } from '../composables/use-option-text.ts'
import { useOverview } from '../composables/use-overview.ts'
import { usePinNames } from '../composables/use-pin-context.ts'
import { useWidgetEnvironment } from '../composables/use-widget-environment.ts'
import { useAppContext } from '../context.ts'
import { defaultWidgets } from '../dashboard/defaults.ts'
import { hasAccess, manifestById } from '../dashboard/manifests.ts'
import { parsePin } from '../dashboard/pin.ts'
import type { PinDetail, PinFailure } from '../dashboard/pin.ts'
import { pinFacts } from '../dashboard/summary.ts'
import { panelClass } from '../ui/classes.ts'

const { t } = useMessages()
const { iam, config } = useAppContext()
const route = useRoute()
const router = useRouter()
const session = useSession()
const overview = useOverview()
const environment = useWidgetEnvironment()
const text = useManifestText()
const option = useOptionText()
const names = usePinNames(config.catalogApiUrl)
const dash = useDashboard({
  iam,
  defaults: () =>
    defaultWidgets({
      newcomer: overview.isNewcomer.value,
      tools: overview.tools.value.length,
    }),
  context: () => ({ tools: overview.tools.value.length }),
})

const parsed = computed(() =>
  parsePin(
    new URLSearchParams(route.fullPath.split('?')[1] ?? ''),
    environment.toolOrigins,
  ),
)
const pin = computed(() => (parsed.value.ok ? parsed.value.pin : undefined))
const manifest = computed(() =>
  pin.value ? manifestById(pin.value.widget) : undefined,
)
const allowed = computed(() =>
  manifest.value ? hasAccess(manifest.value, environment.holder.value) : false,
)
const toolLabel = computed(() =>
  pin.value ? t(`dashboard.pin.tools.${pin.value.tool}` as MessageKey) : '',
)
const kindLabel = computed(() =>
  pin.value ? t(`dashboard.pin.kinds.${pin.value.kind}` as MessageKey) : '',
)
const toolOrigin = computed(() =>
  pin.value ? environment.toolOrigins[pin.value.tool] : undefined,
)

const title = ref('')
const hasTitle = computed(
  () => manifest.value?.options.properties.title !== undefined,
)
const options = computed(() =>
  pin.value
    ? {
        ...pin.value.options,
        ...(hasTitle.value ? { title: title.value } : {}),
      }
    : {},
)
const shownTitle = computed(
  () => title.value || (manifest.value ? text.title(manifest.value) : ''),
)
const size = computed(() =>
  manifest.value
    ? `${manifest.value.defaultSize.w} × ${manifest.value.defaultSize.h}`
    : '',
)
const duplicate = computed(() =>
  dash.widgets.some(
    (widget) =>
      widget.type === pin.value?.widget &&
      JSON.stringify({ ...widget.options, title: '' }) ===
        JSON.stringify({ ...pin.value?.options, title: '' }),
  ),
)
const adjusted = computed(() =>
  (pin.value?.adjusted ?? [])
    .map((name) => t(`dashboard.options.fields.${name}.label` as MessageKey))
    .join(', '),
)
const facts = computed(() =>
  pin.value
    ? pinFacts(pin.value, {
        fact: (name, values) =>
          t(`dashboard.pin.facts.${name}` as MessageKey, values),
        databrowserOrigin: environment.toolOrigins.databrowser,
        optionValue: (name, value) =>
          option.value(
            name,
            manifest.value?.options.properties[name] ?? {},
            value,
          ),
        stationNames: names.stationNames.value,
        datasetTitles: names.datasetTitles.value,
      })
    : [],
)

const saveFailed = ref<'error' | 'too-large' | null>(null)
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
watch(
  pin,
  (value) => {
    title.value = value?.title ?? ''
    if (!value) return
    void names.load(
      value.widget === 'odh-timeseries-chart'
        ? String(value.options.stationType)
        : undefined,
      value.widget === 'odh-map-view',
    )
  },
  { immediate: true },
)
onMounted(() => window.scrollTo(0, 0))

async function confirm() {
  if (!pin.value) return
  saveFailed.value = null
  const placed = await dash.addAndSave(pin.value.widget, options.value, {
    tool: pin.value.tool,
    kind: pin.value.kind,
    at: new Date().toISOString(),
  })
  if (placed) {
    await router.push({ path: '/', query: { pinned: '1' } })
  } else {
    saveFailed.value = dash.failure === 'too-large' ? 'too-large' : 'error'
  }
}

const problem = computed(() => {
  const failure: PinFailure | undefined = parsed.value.ok
    ? undefined
    : parsed.value.failure
  switch (failure?.reason) {
    case 'unknown-tool':
      return {
        title: t('dashboard.pin.problems.unknownTool.title'),
        text: t('dashboard.pin.problems.unknownTool.text', {
          tool: failure.tool,
        }),
      }
    case 'unknown-kind':
      return {
        title: t('dashboard.pin.problems.unknownKind.title'),
        text: t('dashboard.pin.problems.unknownKind.text', {
          tool: t(`dashboard.pin.tools.${failure.tool}` as MessageKey),
          kinds: (pinKinds[failure.tool as keyof typeof pinKinds] ?? [])
            .map((kind) =>
              t(`dashboard.pin.kinds.${kind}` as MessageKey).toLowerCase(),
            )
            .join(', '),
        }),
      }
    case 'unsupported-version':
      return {
        title: t('dashboard.pin.problems.version.title'),
        text: t('dashboard.pin.problems.version.text', {
          version: failure.version,
        }),
      }
    case 'too-large':
      return {
        title: t('dashboard.pin.problems.tooLarge.title'),
        text: t('dashboard.pin.problems.tooLarge.text', {
          chars: failure.chars,
          max: MAX_PAYLOAD_CHARS,
        }),
      }
    case 'invalid-payload':
      return {
        title: t('dashboard.pin.problems.invalid.title'),
        text: t('dashboard.pin.problems.invalid.text', {
          detail: t(
            `dashboard.pin.problems.details.${detailKey[failure.detail]}` as MessageKey,
          ),
        }),
      }
    case 'missing':
      return {
        title: t('dashboard.pin.problems.missing.title'),
        text: t('dashboard.pin.problems.missing.text', {
          parameter: failure.parameter,
        }),
      }
    default:
      return {
        title: t('dashboard.pin.problems.malformed.title'),
        text: t('dashboard.pin.problems.malformed.text'),
      }
  }
})

const detailKey: Record<PinDetail, string> = {
  'url-required': 'url',
  'url-not-address': 'notAddress',
  'url-origin': 'origin',
  'origin-unknown': 'originUnknown',
  'url-not-table': 'notTable',
  'not-object': 'notObject',
  'widget-unavailable': 'unavailable',
}

const requestHref = computed(() => `mailto:${config.helpEmail}`)
</script>

<template>
  <div :class="[container, 'flex max-w-[920px] flex-col gap-6 py-6 sm:py-8']">
    <template v-if="!overview.signedIn.value">
      <PageHeader :title="t('dashboard.pin.signedOutTitle')" />
      <section
        v-if="pin"
        :class="[panelClass, 'flex flex-col gap-3']"
        data-testid="pin-signed-out"
      >
        <p class="text-body-sm text-ink-muted">
          {{ t('dashboard.pin.wantsToAdd', { tool: toolLabel }) }}
        </p>
        <p class="text-body-lg font-bold">{{ shownTitle }}</p>
        <p class="text-body text-ink-muted">
          {{ t('dashboard.pin.afterSignIn', { kind: kindLabel }) }}
        </p>
      </section>
      <Alert v-else tone="danger" :title="problem.title">{{
        problem.text
      }}</Alert>
      <div v-if="pin" class="flex flex-wrap gap-3">
        <Button size="lg" @click="session.signIn(route.fullPath)">{{
          t('dashboard.pin.signIn')
        }}</Button>
        <Button v-if="toolOrigin" variant="ghost" :href="toolOrigin">{{
          t('dashboard.pin.cancelTo', { tool: toolLabel })
        }}</Button>
      </div>
    </template>

    <template v-else>
      <PageHeader
        :title="t('dashboard.pin.title')"
        :description="t('dashboard.pin.description')"
      />

      <Alert v-if="!pin" tone="danger" :title="problem.title">
        <p>{{ problem.text }}</p>
        <Button size="sm" class="mt-3" href="/">{{
          t('dashboard.pin.goToDashboard')
        }}</Button>
      </Alert>

      <Alert
        v-else-if="!allowed && manifest"
        tone="warning"
        :title="t('dashboard.pin.noRoleTitle')"
      >
        <p>
          {{
            t('dashboard.pin.noRoleBody', {
              title: text.title(manifest),
              role: manifest.requiredRole ?? '',
              tool: toolLabel,
            })
          }}
        </p>
        <div class="mt-3 flex flex-wrap gap-3">
          <Button size="sm" :href="requestHref">{{
            t('dashboard.host.requestAccess')
          }}</Button>
          <Button size="sm" variant="ghost" :href="toolOrigin ?? '/'">{{
            t('dashboard.pin.backTo', { tool: toolLabel })
          }}</Button>
        </div>
      </Alert>

      <template v-else-if="manifest && pin">
        <section
          :class="[panelClass, 'flex flex-col gap-4']"
          aria-labelledby="pin-what"
        >
          <div class="flex flex-wrap items-center gap-2">
            <h2 id="pin-what" class="text-heading">{{ shownTitle }}</h2>
            <Tag tone="muted">{{ kindLabel }}</Tag>
          </div>
          <p class="text-body text-ink-muted">
            {{
              t('dashboard.pin.fromTool', {
                tool: toolLabel,
                widget: text.title(manifest),
              })
            }}
          </p>
          <FactList variant="wide" :items="facts" />
        </section>

        <section
          :aria-label="t('dashboard.pin.preview')"
          class="flex flex-col gap-2"
        >
          <h2 class="text-eyebrow-lg text-ink-muted uppercase">
            {{ t('dashboard.pin.preview') }}
          </h2>
          <div class="rounded-control border-line h-64 overflow-hidden border">
            <WidgetHost :widget="{ type: pin.widget, options }" />
          </div>
        </section>

        <section
          :class="[panelClass, 'flex flex-col gap-4']"
          aria-labelledby="pin-where"
        >
          <h2 id="pin-where" class="text-heading">
            {{ t('dashboard.pin.whereTitle') }}
          </h2>
          <p class="text-body">{{ t('dashboard.pin.whereBody', { size }) }}</p>
          <FormField
            v-if="hasTitle"
            v-slot="field"
            :label="t('dashboard.pin.titleField')"
          >
            <TextInput v-bind="field" v-model="title" maxlength="80" />
          </FormField>
          <InlineNotice v-if="duplicate" tone="sunken">{{
            t('dashboard.pin.duplicate')
          }}</InlineNotice>
          <InlineNotice v-if="pin.adjusted.length" tone="sunken">{{
            t('dashboard.pin.adjusted', { fields: adjusted })
          }}</InlineNotice>
          <Alert v-if="dash.full" tone="danger">{{
            t('dashboard.pin.full')
          }}</Alert>
          <Alert v-if="dash.status === 'error'" tone="danger">{{
            t('dashboard.pin.loadFailed')
          }}</Alert>
          <Alert
            v-if="dash.status === 'unreadable' || dash.status === 'unsupported'"
            tone="warning"
            >{{ t('dashboard.pin.unreadable') }}</Alert
          >
          <p class="text-body-sm text-ink-muted">
            {{ t('dashboard.pin.unverified', { tool: toolLabel }) }}
          </p>
        </section>

        <SaveFailedNotice
          v-if="saveFailed === 'error'"
          :message="t('dashboard.pin.saveFailed')"
          :retry-label="t('dashboard.page.retry')"
          @retry="confirm"
        />
        <Alert v-if="saveFailed === 'too-large'" tone="danger">{{
          t('dashboard.pin.tooLarge')
        }}</Alert>

        <div class="flex flex-wrap gap-3">
          <Button
            :loading="dash.saving"
            :disabled="dash.full || dash.status !== 'ready'"
            @click="confirm"
          >
            {{ t('dashboard.pin.confirm') }}
          </Button>
          <Button variant="ghost" :href="toolOrigin ?? '/'">{{
            t('dashboard.pin.cancel')
          }}</Button>
        </div>
      </template>
    </template>
  </div>
</template>
