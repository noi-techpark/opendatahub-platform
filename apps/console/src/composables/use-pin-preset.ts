import { formatDateTime } from '@opendatahub/catalog-ui'
import type { Options } from '@opendatahub/widgets/core'
import type { MessageKey } from '@opendatahub/i18n'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { MAX_PAYLOAD_CHARS, pinKinds, pinParams } from '@opendatahub/pin'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppContext } from '../context.ts'
import { hasAccess, hasOptions, manifestById } from '../dashboard/manifests.ts'
import { storedOptions } from '../dashboard/options.ts'
import { parsePin } from '../dashboard/pin.ts'
import type { PinDetail, PinFailure, PinResult } from '../dashboard/pin.ts'
import { pinFacts } from '../dashboard/summary.ts'
import type { Dashboard } from './use-dashboard.ts'
import { useManifestText } from './use-manifest-text.ts'
import { useOptionText } from './use-option-text.ts'
import { useOverview } from './use-overview.ts'
import { usePinNames } from './use-pin-context.ts'
import { useWidgetEnvironment } from './use-widget-environment.ts'

/** The station types a chart's options draw, whether set by the form or by a pin's series. */
function stationTypesOf(options: Options): string[] {
  const series = (
    Array.isArray(options.series) ? options.series : []
  ) as Array<{
    stationType?: unknown
  }>
  const types = series.map((entry) => String(entry.stationType ?? ''))
  return [
    ...new Set(types.length > 0 ? types : [String(options.stationType)]),
  ].filter(Boolean)
}

const detailKey: Record<PinDetail, string> = {
  'url-required': 'url',
  'url-not-address': 'notAddress',
  'url-origin': 'origin',
  'origin-unknown': 'originUnknown',
  'url-not-table': 'notTable',
  'not-object': 'notObject',
  'widget-unavailable': 'unavailable',
  'chart-title': 'chartTitle',
  'chart-range-missing': 'chartRangeMissing',
  'chart-range-form': 'chartRangeForm',
  'chart-range-preset': 'chartRangePreset',
  'chart-range-date': 'chartRangeDate',
  'chart-range-order': 'chartRangeOrder',
  'chart-range-long': 'chartRangeLong',
  'chart-series-missing': 'chartSeriesMissing',
  'chart-series-entry': 'chartSeriesEntry',
}

/**
 * A pin link as a preset of "Add widget": the link is read once and then shown in the catalogue's
 * own drawer, at the step where a widget is previewed and configured, filled in from the link.
 * Nothing is added to the dashboard until the person confirms there.
 */
export function usePinPreset(dash: Dashboard) {
  const { t } = useMessages()
  const locale = useLocale()
  const route = useRoute()
  const router = useRouter()
  const { config } = useAppContext()
  const overview = useOverview()
  const environment = useWidgetEnvironment()
  const text = useManifestText()
  const option = useOptionText()
  const names = usePinNames(config.catalogApiUrl, config.timeseriesApiUrl)

  const captured = ref<PinResult>()
  const open = ref(false)
  const local = ref<Options>({})

  const incoming = computed(() =>
    route.path === '/pin'
      ? parsePin(
          pinParams(new URL(route.fullPath, window.location.origin)),
          environment.toolOrigins,
        )
      : undefined,
  )
  // What a signed-out visitor is told about, and what the drawer shows once they are signed in.
  const source = computed(() => captured.value ?? incoming.value)

  // The link is taken from the address once and the address is cleaned, so a reload or a Save
  // later does not bring the same pin back. A signed-out visitor keeps it in the fragment, which
  // the sign-in holds in this tab's storage as the path to return to.
  watch(
    () => (overview.signedIn.value ? incoming.value : undefined),
    (result) => {
      if (!result) return
      captured.value = result
      void router.replace('/')
    },
    { immediate: true },
  )

  const pin = computed(() => (source.value?.ok ? source.value.pin : undefined))
  const manifest = computed(() =>
    pin.value ? manifestById(pin.value.widget) : undefined,
  )
  const allowed = computed(() =>
    manifest.value
      ? hasAccess(manifest.value, environment.holder.value)
      : false,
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

  watch(
    pin,
    (value) => {
      local.value = value ? JSON.parse(JSON.stringify(value.options)) : {}
      if (!value) return
      void names.load(
        value.widget === 'odh-timeseries-chart'
          ? stationTypesOf(value.options)
          : [],
        value.widget === 'odh-map-view',
      )
    },
    { immediate: true },
  )

  /** What would be added: the options as the person left them in the form, corrected against the schema. */
  const options = computed<Options>(() =>
    manifest.value
      ? storedOptions(manifest.value, local.value).options
      : local.value,
  )
  const configurable = computed(
    () => !!manifest.value && hasOptions(manifest.value),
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
    pin.value && manifest.value
      ? pinFacts(pin.value, {
          fact: (name, values) =>
            t(`dashboard.pin.facts.${name}` as MessageKey, values),
          optionValue: (name, value) =>
            option.value(
              name,
              manifest.value?.options.properties[name] ?? {},
              value,
            ),
          dateTime: (value) => formatDateTime(value, locale.current.value),
          stationNames: names.stationNames.value,
          datasetTitles: names.datasetTitles.value,
        })
      : [],
  )

  /** What is wrong with the link itself, worded for the drawer. */
  const problem = computed(() => {
    const failure: PinFailure | undefined =
      source.value && !source.value.ok ? source.value.failure : undefined
    if (!failure) return undefined
    switch (failure.reason) {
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
              failure.values,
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

  const setLocal = (value: Options) => {
    local.value = value
  }

  /** Shows the pin in the drawer; the page then decides whether the dashboard can take it. */
  function begin() {
    open.value = true
  }

  /** The pin is answered, by adding it or by leaving it. */
  function finish() {
    open.value = false
    captured.value = undefined
  }

  const signedOutTitle = computed(() => {
    const options = pin.value?.options ?? {}
    const named = [options.title, options.label].find(
      (value): value is string => typeof value === 'string' && value !== '',
    )
    return named ?? (manifest.value ? text.title(manifest.value) : '')
  })

  return reactive({
    captured,
    pin,
    manifest,
    allowed,
    toolLabel,
    kindLabel,
    toolOrigin,
    local,
    setLocal,
    options,
    configurable,
    duplicate,
    adjusted,
    facts,
    problem,
    open,
    begin,
    finish,
    signedOutTitle,
  })
}

export type PinPreset = ReturnType<typeof usePinPreset>
