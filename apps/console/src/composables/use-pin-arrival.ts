import { useMessages } from '@opendatahub/i18n/vue'
import { watch } from 'vue'
import type { PinResult } from '../dashboard/pin.ts'
import type { AddFlow, Problem } from './use-add-flow.ts'
import type { Dashboard } from './use-dashboard.ts'
import { useManifestText } from './use-manifest-text.ts'
import type { PinLink } from './use-pin-link.ts'

/**
 * Answers a pin link in the add panel once the dashboard has been read: the widget goes in through
 * the add flow like any other, or the panel says what stops it (a damaged link, a role the person
 * lacks, a dashboard that is full or cannot be read, until a retry reads it). The link is finished
 * when the panel closes.
 */
export function usePinArrival(dash: Dashboard, flow: AddFlow, link: PinLink) {
  const { t } = useMessages()
  const text = useManifestText()
  let answered: PinResult | undefined
  /** The pin the dashboard could not take yet: a retry that reads it puts the widget in. */
  let waiting: PinResult | undefined

  const dashboardProblem = (): string | undefined => {
    if (dash.status === 'error') return t('dashboard.pin.loadFailed')
    if (dash.status !== 'ready') return t('dashboard.pin.unreadable')
    if (dash.full) return t('dashboard.pin.full')
    return undefined
  }

  function arrive(result: PinResult) {
    const browse = dash.status === 'ready' && !dash.full
    const problem = link.problem
    if (!result.ok && problem) {
      flow.fail({ ...problem, browse })
      return
    }
    const manifest = link.manifest
    if (!result.ok || !manifest) return
    const tool = link.toolLabel
    if (!link.allowed) {
      flow.fail({
        title: t('dashboard.pin.noRoleTitle'),
        text: t('dashboard.pin.noRoleBody', {
          title: text.title(manifest),
          role: manifest.requiredRole ?? '',
          tool,
        }),
        tool: result.pin.tool,
        request: true,
        browse,
      })
      return
    }
    const blocked = dashboardProblem()
    waiting = blocked && dash.status !== 'ready' ? result : undefined
    if (!blocked) flow.start()
    const id = blocked
      ? null
      : flow.choose(manifest, {
          options: result.pin.options,
          origin: {
            tool: result.pin.tool,
            kind: result.pin.kind,
            fixed: result.pin.fixed,
          },
        })
    if (id) return
    const reason: Problem = {
      title: t('dashboard.pin.notNow'),
      text: blocked ?? t('dashboard.pin.unreadable'),
      tool: result.pin.tool,
      browse,
    }
    flow.fail(reason)
  }

  watch(
    [() => link.captured, () => dash.status],
    ([captured, status]) => {
      if (!captured || captured === answered || status === 'loading') return
      answered = captured
      arrive(captured)
    },
    { immediate: true },
  )

  watch(
    () => dash.status,
    (status) => {
      if (status !== 'ready' || !waiting || waiting !== answered) return
      const result = waiting
      waiting = undefined
      arrive(result)
    },
  )

  watch(
    () => flow.open,
    (open) => {
      if (open || !answered) return
      answered = undefined
      waiting = undefined
      link.finish()
    },
  )
}
