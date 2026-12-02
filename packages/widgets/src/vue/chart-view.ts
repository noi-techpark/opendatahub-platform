// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { SeriesChart } from 'opendatahub-vue-design'
import { defineComponent, h } from 'vue'
import type { PropType, VNode } from 'vue'
import type { Language } from '../language.ts'
import { translator } from '../language.ts'
import { chartLabels, strings } from '../timeseries-chart/strings.ts'
import type { ChartModel, ChartState } from './chart-model.ts'

const intlLocale = { en: 'en-GB', it: 'it-IT', de: 'de-DE' } as const

/** The line under the title: what is measured, over which window, grouped how. */
function subtitle(state: ChartState, language: Language) {
  const t = translator(strings, language)
  const locale = intlLocale[language]
  const day = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
  const window = state.absolute
    ? t('window', {
        from: day.format(state.range.from),
        to: day.format(state.range.to),
      })
    : t(`period${state.period}` as const)
  const grouping =
    state.aggregation === 'none'
      ? t('groupNone')
      : `${t(`group${state.aggregation[0]!.toUpperCase()}${state.aggregation.slice(1)}` as 'groupHour')} ${t(`stat${state.statistic[0]!.toUpperCase()}${state.statistic.slice(1)}` as 'statMean')}`
  return [state.dataTypes.join(', '), window, grouping]
    .filter(Boolean)
    .join(' · ')
}

function notice(
  text: string,
  retry?: { label: string; run: () => void },
): VNode {
  return h(
    'div',
    { class: 'grid place-content-center gap-2 py-8 text-center' },
    [
      h(
        'p',
        {
          class: 'text-body-sm text-ink-muted',
          role: retry ? 'alert' : 'status',
        },
        text,
      ),
      retry
        ? h(
            'button',
            {
              type: 'button',
              class:
                'justify-self-center text-body-sm underline underline-offset-2',
              onClick: retry.run,
            },
            retry.label,
          )
        : undefined,
    ],
  )
}

/** The widget: a title, the line under it, and the design system's chart with the states a load goes through. */
export const ChartView = defineComponent({
  name: 'OdhTimeseriesChart',
  props: {
    model: { type: Object as PropType<ChartModel>, required: true },
    language: { type: String as PropType<Language>, required: true },
  },
  setup(props) {
    const t = translator(strings, props.language)
    const retry = {
      label: t('tryAgain'),
      run: () => void props.model.load(true),
    }

    return () => {
      const state = props.model.state.value
      const body =
        state.status === 'empty'
          ? notice(t('chooseStation'))
          : state.status === 'error'
            ? notice(t('loadFailed'), retry)
            : state.status === 'ready' && state.lines.length === 0
              ? notice(t('noValues'))
              : h(SeriesChart, {
                  series: state.lines,
                  range: state.range,
                  loading: state.status === 'loading',
                  // Many sensors report only on change, so a pause holds the last value, as in the databrowser
                  gaps: 'hold',
                  valueRow: false,
                  labels: chartLabels[props.language],
                  locale: intlLocale[props.language],
                })
      return h(
        'section',
        {
          class:
            'flex h-full min-h-0 flex-col gap-2 overflow-auto bg-surface p-4 text-ink',
        },
        [
          h(
            'header',
            {
              class:
                'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5',
            },
            [
              h(
                'h2',
                { class: 'min-w-0 text-body-lg font-bold leading-tight' },
                state.title || t('defaultTitle'),
              ),
              h(
                'span',
                { class: 'text-body-sm text-ink-muted' },
                subtitle(state, props.language),
              ),
            ],
          ),
          body,
        ],
      )
    }
  },
})
