import { IamError } from '@opendatahub/api'
import type { StoredData, UserData } from '@opendatahub/api'
import { useSessionState } from '@opendatahub/auth/vue'
import { getCurrentScope, onScopeDispose, ref, shallowRef, watch } from 'vue'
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
  /**
   * Numbers every read and write: an answer is applied only while its number is the last one and
   * the person is still the one it was asked for, so nothing of one person reaches another.
   */
  ticket: number
  refreshing: boolean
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
      ticket: 0,
      refreshing: false,
      saving: ref(false),
    }
    shared.set(context, entry)
  }
  return entry
}

const isConflict = (error: unknown) =>
  error instanceof IamError && error.status === 412

/**
 * The person's console settings in IAM user data `console.settings`, read once per person and app,
 * read again when the page comes back into view (a change made on another device then applies here),
 * and written with the version that was read. Nothing is read until `ensure` asks for it.
 */
export function useConsoleSettings() {
  const context = useAppContext()
  const { iam } = context
  const { subject } = useSessionState()
  const state = sharedOf(context)

  /** A claim on the shared state for the person signed in now; stale once another one is taken. */
  function claim() {
    const ticket = ++state.ticket
    const person = subject.value
    return () => state.ticket === ticket && state.subject === person
  }

  function apply(read: StoredData | undefined) {
    state.stored = read?.data
    state.version = read?.version
    const next = parseSettings(read?.data)
    if (next.storeWidgets !== state.settings.value.storeWidgets) {
      state.settings.value = next
    }
  }

  async function load(): Promise<void> {
    state.subject = subject.value
    const current = claim()
    state.saving.value = false
    if (!state.subject) {
      state.status.value = 'idle'
      state.settings.value = defaultSettings
      return
    }
    state.status.value = 'loading'
    try {
      const read = await iam.getData(SETTINGS_NAMESPACE)
      if (!current()) return
      apply(read)
      state.status.value = 'ready'
    } catch {
      if (current()) state.status.value = 'error'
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

  /**
   * Reads the settings again without showing a read in progress; a failed read keeps what is known.
   * Skipped while a read or a write is out, whose answer is newer anyway.
   */
  async function refresh(): Promise<void> {
    if (
      state.status.value !== 'ready' ||
      state.saving.value ||
      state.refreshing ||
      state.subject !== subject.value
    ) {
      return
    }
    state.refreshing = true
    const current = claim()
    try {
      const read = await iam.getData(SETTINGS_NAMESPACE)
      if (current()) apply(read)
    } catch {
      // The last answer stands until a read succeeds.
    } finally {
      state.refreshing = false
    }
  }

  async function write(
    change: Partial<ConsoleSettings>,
    current: () => boolean,
  ): Promise<boolean> {
    const next = { ...parseSettings(state.stored), ...change }
    const written = await iam.putData(
      SETTINGS_NAMESPACE,
      settingsDocument(state.stored, next, new Date()),
      state.version ? { ifMatch: state.version } : { create: true },
    )
    if (!current()) return false
    apply(written)
    return true
  }

  /**
   * Saves a change of the person's own intent. Another tab's write in between is read and only the
   * change applied over it, since the setting is the person's either way. A change of person while it
   * is out drops it.
   */
  async function save(change: Partial<ConsoleSettings>): Promise<boolean> {
    if (state.status.value !== 'ready' || state.subject !== subject.value) {
      return false
    }
    state.saving.value = true
    const current = claim()
    try {
      try {
        return await write(change, current)
      } catch (error) {
        if (!isConflict(error) || !current()) return false
        const read = await iam.getData(SETTINGS_NAMESPACE)
        if (!current()) return false
        apply(read)
        return await write(change, current)
      }
    } catch {
      return false
    } finally {
      if (current()) state.saving.value = false
    }
  }

  watch(subject, (person) => {
    if (state.wanted && state.subject !== person) {
      void load()
    }
  })

  const onVisible = () => {
    if (document.visibilityState === 'visible') void refresh()
  }
  if (getCurrentScope()) {
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    onScopeDispose(() => {
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    })
  }

  return {
    status: state.status,
    settings: state.settings,
    saving: state.saving,
    ensure,
    load,
    refresh,
    save,
  }
}
