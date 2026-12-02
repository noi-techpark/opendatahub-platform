import { IamError } from '@opendatahub/api'
import type { UserData } from '@opendatahub/api'
import { useSessionState } from '@opendatahub/auth/vue'
import { ref, shallowRef, watch } from 'vue'
import type { Ref, ShallowRef } from 'vue'
import { useAppContext } from '../context.ts'
import type { AppContext } from '../context.ts'
import {
  defaultSettings,
  parseSettings,
  settingsDocument,
  SETTINGS_NAMESPACE,
} from '../settings/console-settings.ts'
import type { ConsoleSettings } from '../settings/console-settings.ts'

export type SettingsStatus = 'idle' | 'loading' | 'ready' | 'error'

interface Shared {
  /** The person the settings were read for; another one reads them anew. */
  subject: string
  /** Some consumer asked for the settings, so a change of person reads them again. */
  wanted: boolean
  status: Ref<SettingsStatus>
  settings: ShallowRef<ConsoleSettings>
  stored: UserData | undefined
  // IAM's ETag of the namespace as last read or written; absent while nothing is stored.
  version: string | undefined
  reads: number
  saving: Ref<boolean>
}

// One copy per app, keyed by its context: the profile page and the dashboard see the same answer.
const shared = new WeakMap<AppContext, Shared>()

function sharedOf(context: AppContext): Shared {
  let entry = shared.get(context)
  if (!entry) {
    entry = {
      subject: '',
      wanted: false,
      status: ref('idle'),
      settings: shallowRef(defaultSettings),
      stored: undefined,
      version: undefined,
      reads: 0,
      saving: ref(false),
    }
    shared.set(context, entry)
  }
  return entry
}

const isConflict = (error: unknown) =>
  error instanceof IamError && error.status === 412

/**
 * The person's console settings in IAM user data `console.settings`, read once per person and app
 * and written with the version that was read. Nothing is read until `ensure` asks for it.
 */
export function useConsoleSettings() {
  const context = useAppContext()
  const { iam } = context
  const { subject } = useSessionState()
  const state = sharedOf(context)

  async function load(): Promise<void> {
    const ticket = ++state.reads
    state.subject = subject.value
    if (!state.subject) {
      state.status.value = 'idle'
      state.settings.value = defaultSettings
      return
    }
    state.status.value = 'loading'
    try {
      const read = await iam.getData(SETTINGS_NAMESPACE)
      if (ticket !== state.reads) return
      state.stored = read?.data
      state.version = read?.version
      state.settings.value = parseSettings(read?.data)
      state.status.value = 'ready'
    } catch {
      if (ticket !== state.reads) return
      state.status.value = 'error'
    }
  }

  /** Reads the settings unless they are read, or being read, for the person signed in now. */
  function ensure(): void {
    state.wanted = true
    if (state.subject === subject.value && state.status.value !== 'idle') {
      return
    }
    void load()
  }

  async function write(next: ConsoleSettings) {
    const written = await iam.putData(
      SETTINGS_NAMESPACE,
      settingsDocument(state.stored, next, new Date()),
      state.version ? { ifMatch: state.version } : { create: true },
    )
    state.stored = written.data
    state.version = written.version
    state.settings.value = parseSettings(written.data)
  }

  /**
   * Saves a change of the person's own intent. Another tab's write in between is read and the change
   * applied over it, since the setting is the person's either way.
   */
  async function save(change: Partial<ConsoleSettings>): Promise<boolean> {
    state.saving.value = true
    const next = { ...state.settings.value, ...change }
    try {
      try {
        await write(next)
      } catch (error) {
        if (!isConflict(error)) throw error
        await load()
        if (state.status.value !== 'ready') return false
        await write(next)
      }
      return true
    } catch {
      return false
    } finally {
      state.saving.value = false
    }
  }

  watch(subject, (current) => {
    if (state.wanted && state.subject !== current) {
      void load()
    }
  })

  return {
    status: state.status,
    settings: state.settings,
    saving: state.saving,
    ensure,
    load,
    save,
  }
}
