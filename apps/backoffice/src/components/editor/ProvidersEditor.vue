<script setup lang="ts">
import {
  Button,
  Checkbox,
  IconButton,
  TextInput,
  type SelectOption,
} from 'opendatahub-vue-design'
import { ArrowDown, ArrowUp, Plus, Trash2 } from '@lucide/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, toRaw, useId, watch } from 'vue'
import {
  matchRef,
  pickerValue,
  providerDraft,
  type Errors,
  type ProviderDraft,
  type RefDraft,
  type RegistryEntry,
} from '../../catalog/forms.ts'
import SearchSelect from '../form/SearchSelect.vue'
import QueryState from '../QueryState.vue'

type RefField = 'provider' | 'technicalProvider'
type TextField = 'license' | 'accessRequest'
type Field = RefField | TextField | 'closed'

interface Column {
  field: Field
  width: string
  mono?: boolean
  type?: string
}

const model = defineModel<ProviderDraft[]>({ required: true })
const props = defineProps<{
  errors: Errors
  /** The registered providers a field may link to; absent while they load or when they failed. */
  registry?: RegistryEntry[]
  /** Why the registered providers could not be read. */
  registryError?: Error | null
}>()

const emit = defineEmits<{ retryRegistry: [] }>()

const { t } = useMessages()
const id = useId()

const columns: Column[] = [
  { field: 'provider', width: 'w-[22%]' },
  { field: 'technicalProvider', width: 'w-[18%]' },
  { field: 'license', width: 'w-28', mono: true },
  { field: 'closed', width: 'w-20' },
  { field: 'accessRequest', width: 'w-auto', mono: true, type: 'url' },
]

const area = 'backoffice.catalog.distributionProviders'
const refFields: Field[] = ['provider', 'technicalProvider']
const isRef = (field: Field): field is RefField => refFields.includes(field)

function label(field: Field) {
  return t(`${area}.columns.${field}.label` as never)
}

function cellLabel(field: Field, index: number) {
  return t(`${area}.columns.${field}.cell` as never, { number: index + 1 })
}

function hint(field: Field) {
  return t(`${area}.columns.${field}.hint` as never)
}

// Rows keep their DOM identity across reordering, so focus follows the moved provider.
const rowKeys = new WeakMap<ProviderDraft, number>()
let nextKey = 0
function keyOf(provider: ProviderDraft) {
  const raw = toRaw(provider)
  if (!rowKeys.has(raw)) rowKeys.set(raw, nextKey++)
  return rowKeys.get(raw)!
}

function nameOf(provider: ProviderDraft, index: number) {
  return (
    provider.provider.name.trim() || t(`${area}.unnamed`, { number: index + 1 })
  )
}

// A registered provider's value in the picker, kept apart from the typed names by its prefix.
const linkOf = (providerId: string) => `id:${providerId}`

const registryOptions = computed<SelectOption[]>(() =>
  (props.registry ?? []).map((entry) => ({
    value: linkOf(entry.id),
    label: pickerValue(entry, props.registry ?? []),
    description: entry.id,
  })),
)

// A linked field whose provider the registry does not list (yet) still shows its name.
function optionsFor(provider: ProviderDraft, field: RefField) {
  const { id: linked, name } = provider[field]
  if (!linked || props.registry?.some((entry) => entry.id === linked))
    return registryOptions.value
  return [
    { value: linkOf(linked), label: name || linked, description: linked },
    ...registryOptions.value,
  ]
}

function pickerModel(provider: ProviderDraft, field: RefField) {
  const draft = provider[field]
  return draft.id ? linkOf(draft.id) : draft.name || undefined
}

// Text typed before the registry arrived is matched once it does, as if it had been typed then.
const typedEarly = new WeakSet<RefDraft>()

function chooseRef(
  provider: ProviderDraft,
  field: RefField,
  value: string | undefined,
) {
  const current = provider[field]
  if (current.id && value === linkOf(current.id)) return
  const entry = props.registry?.find((item) => linkOf(item.id) === value)
  if (entry) {
    provider[field] = { name: entry.name, id: entry.id }
    return
  }
  provider[field] = settled(matchRef(value ?? '', props.registry ?? []))
  if (!props.registry) typedEarly.add(toRaw(provider[field]))
}

// A linked field reads the registry's spelling of the name.
function settled(draft: RefDraft): RefDraft {
  const registered = props.registry?.find((entry) => entry.id === draft.id)
  return registered ? { name: registered.name, id: registered.id } : draft
}

watch(
  () => props.registry,
  (registry) => {
    if (!registry) return
    for (const provider of model.value) {
      for (const field of ['provider', 'technicalProvider'] as const) {
        const draft = provider[field]
        if (draft.id || !typedEarly.has(toRaw(draft))) continue
        provider[field] = matchRef(draft.name, registry)
      }
    }
  },
)

function linkedId(provider: ProviderDraft, field: RefField) {
  return provider[field].id
}

// Said only once the registry is known, so a loading list does not mark every name as unregistered.
function unregistered(provider: ProviderDraft, field: RefField) {
  return (
    props.registry !== undefined &&
    !provider[field].id &&
    Boolean(provider[field].name.trim())
  )
}

function cellId(provider: ProviderDraft, field: Field) {
  return `${id}-${keyOf(provider)}-${field}`
}

function errorOf(index: number, field: Field) {
  const error = props.errors[`providers.${index}.${field}`]
  return error ? t(error.key, error.values) : ''
}

function describedBy(provider: ProviderDraft, index: number, field: Field) {
  const ids = [`${id}-hint-${field}`]
  if (errorOf(index, field)) ids.push(`${cellId(provider, field)}-error`)
  return ids.join(' ')
}

async function focus(target: string) {
  await nextTick()
  document.getElementById(target)?.focus()
}

function move(index: number, offset: -1 | 1) {
  const list = [...model.value]
  const [moved] = list.splice(index, 1)
  list.splice(index + offset, 0, moved!)
  model.value = list
  const target = index + offset
  const atEdge = offset < 0 ? target === 0 : target === list.length - 1
  const direction = offset < 0 !== atEdge ? 'up' : 'down'
  void focus(`${id}-${keyOf(moved!)}-${direction}`)
}

function remove(index: number) {
  model.value = model.value.filter((_, position) => position !== index)
  void focus(`${id}-add`)
}

function add() {
  const provider = providerDraft()
  model.value = [...model.value, provider]
  void focus(cellId(provider, 'provider'))
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p v-if="errors.providers" class="text-body-sm text-danger" role="alert">
      {{ t(errors.providers.key, errors.providers.values) }}
    </p>
    <dl
      class="text-body-sm text-ink-muted grid gap-x-6 gap-y-0.5 lg:grid-cols-2"
    >
      <div v-for="column in columns" :key="column.field">
        <dt class="text-ink inline font-semibold">
          {{ label(column.field) }}:
        </dt>
        <dd :id="`${id}-hint-${column.field}`" class="ml-1 inline">
          {{ hint(column.field) }}
        </dd>
      </div>
    </dl>
    <QueryState
      v-if="!registry"
      :loading="!registryError"
      :loading-text="t(`${area}.registryLoading`)"
      :error="registryError"
      @retry="emit('retryRegistry')"
    />
    <div class="border-line rounded-control overflow-x-auto border">
      <table
        class="text-body-sm [&_td]:border-line w-full min-w-[48rem] table-fixed border-separate border-spacing-0 [&_td]:align-top [&_tr:not(:last-child)_td]:border-b"
      >
        <caption class="sr-only">
          {{
            t(`${area}.caption`)
          }}
        </caption>
        <colgroup>
          <col
            v-for="column in columns"
            :key="column.field"
            :class="column.width"
          />
          <col class="w-[6.75rem]" />
        </colgroup>
        <thead class="bg-surface-muted">
          <tr class="text-left">
            <th
              v-for="column in columns"
              :key="column.field"
              scope="col"
              class="border-line border-b px-2 py-2 font-semibold leading-tight"
              :class="{ 'text-center': column.field === 'closed' }"
              :aria-describedby="`${id}-hint-${column.field}`"
            >
              {{ label(column.field) }}
            </th>
            <th scope="col" class="border-line border-b px-2 py-2">
              <span class="sr-only">{{ t(`${area}.orderAndRemoval`) }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(provider, index) in model"
            :id="`${id}-${keyOf(provider)}`"
            :key="keyOf(provider)"
            class="bg-surface"
          >
            <td
              v-for="column in columns"
              :key="column.field"
              class="px-1.5 py-1.5"
              :class="{ 'text-center': column.field === 'closed' }"
            >
              <Checkbox
                v-if="column.field === 'closed'"
                :id="cellId(provider, 'closed')"
                v-model="provider.closed"
                class="justify-center"
                :aria-describedby="`${id}-hint-closed`"
              >
                <span class="sr-only">{{ cellLabel('closed', index) }}</span>
              </Checkbox>
              <template v-else-if="isRef(column.field)">
                <SearchSelect
                  :id="cellId(provider, column.field)"
                  :model-value="pickerModel(provider, column.field)"
                  :label="cellLabel(column.field, index)"
                  :options="optionsFor(provider, column.field)"
                  allow-custom
                  block
                  :title="provider[column.field].name || undefined"
                  :invalid="Boolean(errorOf(index, column.field))"
                  :aria-describedby="describedBy(provider, index, column.field)"
                  @update:model-value="
                    chooseRef(provider, column.field, $event)
                  "
                />
                <span
                  v-if="linkedId(provider, column.field)"
                  class="text-caption text-ink-muted mt-1 block font-mono"
                >
                  {{
                    t(`${area}.linked`, {
                      id: linkedId(provider, column.field)!,
                    })
                  }}
                </span>
                <span
                  v-if="unregistered(provider, column.field)"
                  class="text-caption text-ink-muted mt-1 block"
                >
                  {{ t(`${area}.notRegistered`) }}
                </span>
                <span
                  v-if="errorOf(index, column.field)"
                  :id="`${cellId(provider, column.field)}-error`"
                  class="text-caption text-danger mt-1 block"
                >
                  {{ errorOf(index, column.field) }}
                </span>
              </template>
              <template v-else>
                <TextInput
                  :id="cellId(provider, column.field)"
                  v-model="provider[column.field]"
                  :label="cellLabel(column.field, index)"
                  hide-label
                  :type="column.type ?? 'text'"
                  :title="provider[column.field] || undefined"
                  :invalid="Boolean(errorOf(index, column.field))"
                  :aria-describedby="describedBy(provider, index, column.field)"
                  :class="{ 'text-caption font-mono': column.mono }"
                />
                <span
                  v-if="errorOf(index, column.field)"
                  :id="`${cellId(provider, column.field)}-error`"
                  class="text-caption text-danger mt-1 block"
                >
                  {{ errorOf(index, column.field) }}
                </span>
              </template>
            </td>
            <td class="whitespace-nowrap px-1.5 py-1.5">
              <span class="flex gap-1">
                <IconButton
                  :id="`${id}-${keyOf(provider)}-up`"
                  :label="
                    t(`${area}.moveUp`, { name: nameOf(provider, index) })
                  "
                  :disabled="index === 0"
                  @click="move(index, -1)"
                >
                  <ArrowUp class="size-4" aria-hidden="true" />
                </IconButton>
                <IconButton
                  :id="`${id}-${keyOf(provider)}-down`"
                  :label="
                    t(`${area}.moveDown`, { name: nameOf(provider, index) })
                  "
                  :disabled="index === model.length - 1"
                  @click="move(index, 1)"
                >
                  <ArrowDown class="size-4" aria-hidden="true" />
                </IconButton>
                <IconButton
                  :label="
                    t(`${area}.remove`, { name: nameOf(provider, index) })
                  "
                  :disabled="model.length === 1"
                  @click="remove(index)"
                >
                  <Trash2 class="text-danger size-4" aria-hidden="true" />
                </IconButton>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div>
      <Button :id="`${id}-add`" size="sm" @click="add">
        <template #leading><Plus class="size-4" aria-hidden="true" /></template>
        {{ t(`${area}.add`) }}
      </Button>
    </div>
  </div>
</template>
