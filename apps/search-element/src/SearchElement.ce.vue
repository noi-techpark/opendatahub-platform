<script setup lang="ts">
import { useUrlState } from '@odh/design-system/url-state/vue'
import { categoryValues } from '@opendatahub/api'
import {
  topicQueries,
  type Category,
  type TopicKey,
} from '@opendatahub/catalog-ui'
import { discoveryMessages } from '@opendatahub/i18n'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useHost,
  useId,
  watch,
} from 'vue'
import { resolveLanguage } from './language.ts'
import { resolveDiscoveryUrl, searchUrl } from './search-url.ts'
import {
  categoryOf,
  queryMaxLength,
  searchElementUrl,
  urlPrefixOf,
} from './search-state.ts'

const props = defineProps<{
  /** Where discovery is served; the default is the production site. */
  discoveryUrl?: string
  /**
   * For a page without a router: the element keeps the text and the category in the page's address,
   * as parameters that start with this prefix. Read once, when the element starts.
   */
  urlPrefix?: string
  /** The text of the search, for a host that keeps it in its own address. */
  q?: string
  /** The category chosen, for a host that keeps it in its own address. */
  category?: string
}>()

const host = useHost()
const inputId = useId()
const prefix = urlPrefixOf(props.urlPrefix)
const url = prefix
  ? useUrlState(searchElementUrl.withPrefix(prefix))
  : undefined
const query = ref(url?.state.value.q ?? props.q ?? '')
const category = ref<Category | undefined>(
  url ? url.state.value.category[0] : categoryOf(props.category),
)

const discovery = computed(() => resolveDiscoveryUrl(props.discoveryUrl))
// The element's own `lang`, or the nearest ancestor's, as for any element; followed when it changes.
const declared = ref<string | null>(null)
function readLanguage() {
  declared.value = host?.closest('[lang]')?.getAttribute('lang') ?? null
}
const watcher = new MutationObserver(readLanguage)
onMounted(() => {
  readLanguage()
  watcher.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['lang'],
    subtree: true,
  })
})
onBeforeUnmount(() => watcher.disconnect())

const text = computed(
  () => discoveryMessages[resolveLanguage(declared.value, navigator.languages)],
)

function toggle(value: Category) {
  category.value = category.value === value ? undefined : value
}

function go(search: { q?: string; category?: Category }) {
  const url = searchUrl(discovery.value, search)
  const proceed = host?.dispatchEvent(
    new CustomEvent('odh-search', {
      detail: { url, ...search },
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  )
  if (proceed !== false) window.location.assign(url)
}

function submit() {
  go({ q: query.value, category: category.value })
}

function emitState() {
  host?.dispatchEvent(
    new CustomEvent('odh-search-state', {
      detail: { q: query.value.trim(), category: category.value },
      bubbles: true,
      composed: true,
    }),
  )
}
watch([query, category], emitState)

// The host's address, or the page's, is followed; what the person typed keeps its spaces.
function follow(q: string, chosen: Category | undefined) {
  if (q !== query.value.trim()) query.value = q
  if (chosen !== category.value) category.value = chosen
}
if (url) {
  // Over the budget the address stops following the element, not the element the address: the
  // text and the category the person set stay, though a refused write has left `url.state`.
  watch(
    () => url.state.value,
    (state) => {
      if (!url.overflow.value) follow(state.q, state.category[0])
    },
  )
  watch(query, (q) => {
    if (q.length <= queryMaxLength) url.set({ q })
  })
  // The text the person typed goes with the category: a write that fitted without a refused text would
  // clear the overflow and the address would hand its older text back to the input.
  watch(category, (chosen) => {
    const q = query.value
    url.set({
      category: chosen ? [chosen] : [],
      ...(q.length <= queryMaxLength ? { q } : {}),
    })
  })
} else {
  watch(
    () => [props.q ?? '', props.category] as const,
    ([q, chosen]) => follow(q, categoryOf(chosen)),
  )
}

const topics = Object.keys(topicQueries) as TopicKey[]
const topicUrl = (key: TopicKey) =>
  searchUrl(discovery.value, { q: topicQueries[key] })
</script>

<template>
  <form class="search" role="search" @submit.prevent="submit">
    <label class="sr-only" :for="inputId">{{ text.searchElement.label }}</label>
    <div class="row">
      <input
        :id="inputId"
        v-model="query"
        type="search"
        enterkeyhint="search"
        autocomplete="off"
        :maxlength="queryMaxLength"
        :placeholder="text.searchElement.placeholder"
      />
      <button type="submit">{{ text.searchElement.submit }}</button>
    </div>
    <div class="group" role="group" :aria-label="text.searchElement.categories">
      <button
        v-for="value in categoryValues"
        :key="value"
        type="button"
        class="chip"
        :aria-pressed="category === value"
        @click="toggle(value)"
      >
        {{ text.categories[value] }}
      </button>
    </div>
    <p v-if="url?.overflow.value" class="note" role="status">
      {{ text.searchElement.urlOverflow }}
    </p>
    <p class="suggestions">
      <span>{{ text.searchElement.suggestions }}</span>
      <a
        v-for="key in topics"
        :key="key"
        :href="topicUrl(key)"
        @click.prevent="go({ q: topicQueries[key] })"
      >
        {{ text.home.topics[key] }}
      </a>
    </p>
  </form>
</template>

<style>
:host {
  --odh-search-ink: #1f2125;
  --odh-search-muted: #565a64;
  --odh-search-line: #e3e4e7;
  --odh-search-surface: #fff;
  --odh-search-primary: #000;
  --odh-search-on-primary: #fff;
  --odh-search-accent: #50742f;
  display: block;
  font-family: inherit;
  color: var(--odh-search-ink);
}

.search {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.row {
  display: flex;
  gap: 0.5rem;
}

input[type='search'] {
  flex: 1;
  min-width: 0;
  min-height: 2.75rem;
  padding: 0 0.875rem;
  border: 1px solid var(--odh-search-line);
  border-radius: 4px;
  background: var(--odh-search-surface);
  color: inherit;
  font: inherit;
}

button {
  min-height: 2.75rem;
  padding: 0 1rem;
  border: 1px solid var(--odh-search-primary);
  border-radius: 4px;
  background: var(--odh-search-primary);
  color: var(--odh-search-on-primary);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.group {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.chip {
  min-height: 2rem;
  padding: 0 0.75rem;
  border-color: var(--odh-search-line);
  background: var(--odh-search-surface);
  color: var(--odh-search-ink);
  font-weight: 400;
}

.chip[aria-pressed='true'] {
  border-color: var(--odh-search-primary);
  background: var(--odh-search-primary);
  color: var(--odh-search-on-primary);
}

.suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  margin: 0;
  color: var(--odh-search-muted);
  font-size: 0.875rem;
}

.note {
  margin: 0;
  color: var(--odh-search-muted);
  font-size: 0.875rem;
}

.suggestions a {
  color: var(--odh-search-ink);
}

input:focus-visible,
button:focus-visible,
a:focus-visible {
  outline: 2px solid var(--odh-search-accent);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: no-preference) {
  button {
    transition: background-color 0.15s;
  }
}
</style>
