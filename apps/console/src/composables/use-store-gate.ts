import type { BlockedStoreWidget } from '@opendatahub/config'
import { computed } from 'vue'
import { useAppContext } from '../context.ts'
import { useConsoleSettings } from './use-console-settings.ts'

/**
 * Whether store widgets run for this person (docs/adr/0001):
 * - `off`: the deployment switch is off, the operator's decision;
 * - `checking`: it is on and the person's opt-in is still being read;
 * - `unreadable`: the opt-in could not be read, so nothing runs;
 * - `opted-out`: the person has not turned them on in the Danger zone;
 * - `on`: both allow them.
 */
export type StoreGateState =
  'off' | 'checking' | 'unreadable' | 'opted-out' | 'on'

/** Every state but `on`: what a notice in place of a store widget or link explains. */
export type StoreNoticeState = Exclude<StoreGateState, 'on'>

/**
 * The one gate of store widgets: the deployment switch first, then the person's opt-in, then the
 * operator's block list for one component or version. Everything that offers, reads or runs a store
 * widget asks it; the person's settings are read only while the switch is on.
 */
export function useStoreGate() {
  const deployment = useAppContext().config.storeWidgets
  const settings = useConsoleSettings()
  if (deployment) settings.ensure()

  const state = computed<StoreGateState>(() => {
    if (!deployment) return 'off'
    const status = settings.status.value
    if (status === 'error') return 'unreadable'
    if (status !== 'ready') return 'checking'
    return settings.settings.value.storeWidgets ? 'on' : 'opted-out'
  })

  return {
    state,
    allowed: computed(() => state.value === 'on'),
    /** The deployment's settings, while its switch is on, whatever the person chose. */
    deployment,
    /** The store's site, offered as Browse widgets only to a person who runs store widgets. */
    browseUrl: computed(() =>
      state.value === 'on' ? deployment?.storeUrl : undefined,
    ),
    retry: settings.load,
    /** The operator's block of this component or version (docs/adr/0002), if there is one. */
    blockOf: (id: string, version: string): BlockedStoreWidget | undefined =>
      deployment?.blocked.find(
        (entry) =>
          entry.id === id.toLowerCase() &&
          (entry.version === undefined || entry.version === version),
      ),
  }
}
