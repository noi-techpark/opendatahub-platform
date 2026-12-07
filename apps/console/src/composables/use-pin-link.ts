import { formatDateTime } from '@opendatahub/catalog-ui'
import type { Options } from '@opendatahub/widgets/core'
import type { MessageKey } from '@opendatahub/i18n'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { MAX_PAYLOAD_CHARS, pinKinds, pinParams } from '@opendatahub/pin'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppContext } from '../context.ts'
import { hasAccess, manifestById } from '../dashboard/manifests.ts'
import { parsePin } from '../dashboard/pin.ts'
import type { PinDetail, PinFailure, PinResult } from '../dashboard/pin.ts'
import { pinFacts } from '../dashboard/summary.ts'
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

/** What a widget's facts name by code or id, which the pin's options only hold: the station types and whether collection titles are wanted. */
interface NameLookup {
  stationTypes?: string[]
  collections?: boolean
}

/** The lookups each widget's pin needs, declared by widget; a widget not listed needs none. */
const nameLookups: Record<string, (options: Options) => NameLookup> = {
  'odh-timeseries-chart': (options) => ({
    stationTypes: stationTypesOf(options),
  }),
  'odh-map-view': () => ({ collections: true }),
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
 * A pin link of another tool (`/pin`), read once: what it pins, whether the person may have it, what
 * to tell about it, and the wording of what is wrong with it. The add flow puts the widget in.
 */
export function usePinLink() {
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

  const incoming = computed(() =>
    route.path === '/pin'
      ? parsePin(
          pinParams(new URL(route.fullPath, window.location.origin)),
          environment.toolOrigins,
        )
      : undefined,
  )
  // What a signed-out visitor is told about, and what the panel puts in once they are signed in.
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
      if (!value) return
      const { stationTypes = [], collections = false } =
        nameLookups[value.widget]?.(value.options) ?? {}
      void names.load(stationTypes, collections)
    },
    { immediate: true },
  )

  const adjusted = computed(() =>
    (pin.value?.adjusted ?? [])
      .map((name) => t(`dashboard.options.fields.${name}.label` as MessageKey))
      .join(', '),
  )
  const facts = computed(() => {
    if (!pin.value || !manifest.value) return []
    const schema = manifest.value.options.properties
    const own = pinFacts(pin.value, {
      fact: (name, values) =>
        t(`dashboard.pin.facts.${name}` as MessageKey, values),
      optionValue: (name, value) =>
        option.value(name, schema[name] ?? {}, value),
      dateTime: (value) => formatDateTime(value, locale.current.value),
      stationNames: names.stationNames.value,
      collectionTitles: names.collectionTitles.value,
    })
    return adjusted.value
      ? [
          ...own,
          { label: t('dashboard.pin.facts.adjusted'), value: adjusted.value },
        ]
      : own
  })

  /** What is wrong with the link itself, worded for the panel. */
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

  /** The link is answered: the panel took it in, or the person left it. */
  function finish() {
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
    facts,
    problem,
    finish,
    signedOutTitle,
  })
}

export type PinLink = ReturnType<typeof usePinLink>
