import type { ApiClient, CreatedApiToken } from '@opendatahub/api'
import type { MessageKey } from '@opendatahub/i18n'
import { useAccess } from '@opendatahub/identity/vue'
import { computed, reactive, ref } from 'vue'
import { useAppContext } from '../context.ts'
import {
  buildGrants,
  emptySelections,
  inheritedRoles,
  selectableRoles,
  type ScopeChoice,
} from '../tokens/grants.ts'
import { iamErrorKey } from './error-message.ts'

export type Expiry = '30' | '90' | '365' | 'never'

const maxNameLength = 64

/** The new-token form: the name, the expiry and, per API, which of the person's roles it carries. */
export function useTokenForm() {
  const { iam } = useAppContext()
  const access = useAccess()
  const apis = ref<ApiClient[]>([])
  const apisStatus = ref<'loading' | 'ready' | 'error'>('loading')
  const name = ref('')
  const expiry = ref<Expiry>('90')
  const choices = reactive<Record<string, ScopeChoice>>({})
  const nameError = ref<MessageKey | null>(null)
  const scopeErrors = ref<string[]>([])
  const formError = ref<MessageKey | null>(null)
  const submitting = ref(false)

  async function loadApis(): Promise<void> {
    apisStatus.value = 'loading'
    try {
      apis.value = await iam.apis()
      for (const api of apis.value) {
        choices[api.clientId] ??= { mode: 'none', roles: [] }
      }
      apisStatus.value = 'ready'
    } catch {
      apisStatus.value = 'error'
    }
  }

  const scopes = computed(() =>
    apis.value.map((api) => {
      const held = access.data.value?.find((a) => a.clientId === api.clientId)
      return {
        clientId: api.clientId,
        label: api.label,
        selectable: selectableRoles(held),
        inherited: inheritedRoles(held),
      }
    }),
  )

  /** The APIs the person can put a role of on a token; one with only inherited roles offers no choice. */
  const grantable = computed(() =>
    scopes.value.filter((scope) => scope.selectable.length > 0),
  )

  const status = computed(() => {
    if (apisStatus.value === 'error' || access.status.value === 'error') {
      return 'error'
    }
    return apisStatus.value === 'ready' && access.ready.value
      ? 'ready'
      : 'loading'
  })

  function validate(): boolean {
    const trimmed = name.value.trim()
    nameError.value =
      trimmed === ''
        ? 'console.tokenForm.errors.nameRequired'
        : trimmed.length > maxNameLength
          ? 'console.tokenForm.errors.nameInvalid'
          : null
    scopeErrors.value = emptySelections(choices)
    return nameError.value === null && scopeErrors.value.length === 0
  }

  /** Asks IAM for the token; `null` while the form has an error to show. */
  async function submit(): Promise<CreatedApiToken | null> {
    formError.value = null
    if (!validate()) return null
    submitting.value = true
    try {
      return await iam.createToken({
        name: name.value.trim(),
        grants: buildGrants(choices),
        ...(expiry.value === 'never'
          ? {}
          : { expiresInDays: Number(expiry.value) }),
      })
    } catch (error) {
      const key = iamErrorKey(error, 'console.tokenForm.errors.failed')
      if (
        key === 'console.tokenForm.errors.nameTaken' ||
        key === 'console.tokenForm.errors.nameInvalid'
      ) {
        nameError.value = key
      } else {
        formError.value = key
      }
      return null
    } finally {
      submitting.value = false
    }
  }

  void loadApis()
  return {
    name,
    expiry,
    choices,
    scopes,
    grantable,
    status,
    nameError,
    scopeErrors,
    formError,
    submitting,
    submit,
    reload: () => Promise.all([loadApis(), access.load()]),
  }
}
