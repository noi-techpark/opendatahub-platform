import type { NameChange } from '@opendatahub/api'
import type { MessageKey } from '@opendatahub/i18n'
import { useMe } from '@opendatahub/identity/vue'
import { computed, ref, watch } from 'vue'
import { useAppContext } from '../context.ts'
import { accountErrorKey } from './account-error.ts'

const maxNameLength = 100

const hasControl = (text: string) =>
  [...text].some((char) => char.charCodeAt(0) < 32 || char === '\u007f')

const isName = (text: string) =>
  text !== '' && [...text].length <= maxNameLength && !hasControl(text)

/** The first and last name of the person, saved through IAM; the shell's `me` is read again after. */
export function useNameForm() {
  const { iam } = useAppContext()
  const me = useMe()
  const firstName = ref('')
  const lastName = ref('')
  const submitting = ref(false)
  const saved = ref(false)
  const error = ref<MessageKey | null>(null)

  watch(
    () => me.data.value,
    (person) => {
      if (!person) return
      firstName.value = person.firstName
      lastName.value = person.lastName
    },
    { immediate: true },
  )

  const change = computed<NameChange>(() => {
    const person = me.data.value
    const first = firstName.value.trim()
    const last = lastName.value.trim()
    return {
      ...(first !== person?.firstName ? { firstName: first } : {}),
      ...(last !== person?.lastName ? { lastName: last } : {}),
    }
  })
  const dirty = computed(() => Object.keys(change.value).length > 0)
  const valid = computed(
    () => isName(firstName.value.trim()) && isName(lastName.value.trim()),
  )

  async function submit(): Promise<void> {
    saved.value = false
    error.value = null
    if (!dirty.value) return
    if (!valid.value) {
      error.value = 'console.profile.errors.invalidName'
      return
    }
    submitting.value = true
    try {
      await iam.changeName(change.value)
      await me.load()
      saved.value = true
    } catch (failure) {
      error.value = accountErrorKey(failure)
    } finally {
      submitting.value = false
    }
  }

  return { firstName, lastName, dirty, submitting, saved, error, submit }
}
