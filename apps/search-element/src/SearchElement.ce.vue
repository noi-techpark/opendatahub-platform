<script setup lang="ts">
import { useUrlState } from 'opendatahub-vue-design/url-state/vue'
import { formatNumber } from '@opendatahub/catalog-ui'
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
import { backgroundStyle, resolveBackground } from './background.ts'
import {
  type CatalogTotals,
  fetchCatalogTotals,
  resolveApiUrl,
} from './catalog-count.ts'
import { resolveLanguage } from './language.ts'
import { parseLinks } from './links.ts'
import { resolveDiscoveryUrl, searchUrl } from './search-url.ts'
import {
  queryMaxLength,
  searchElementUrl,
  urlPrefixOf,
} from './search-state.ts'

const props = defineProps<{
  /** Where discovery is served; the default is the production site. */
  discoveryUrl?: string
  /** The catalog API the count of datasets is read from; the default is the production one. */
  apiUrl?: string
  /** Leaves out the headline and the count line, so the box (and the links) remain. */
  hideHero?: boolean
  /** Link buttons under the box, as a JSON array of `{ "label": "…", "href": "…" }`. */
  links?: string
  /**
   * For a page without a router: the element keeps the text in the page's address, as a parameter
   * that starts with this prefix. Read once, when the element starts.
   */
  urlPrefix?: string
  /** The text of the search, for a host that keeps it in its own address. */
  q?: string
  /** A picture covering the band, an http(s) or relative URL; without it the band is plain. */
  backgroundImage?: string
  /** How strongly the band's colour veils the picture, 0.6 (the least, for contrast) to 1. */
  backgroundOverlay?: string
}>()

const host = useHost()
const inputId = useId()
const prefix = urlPrefixOf(props.urlPrefix)
const url = prefix
  ? useUrlState(searchElementUrl.withPrefix(prefix))
  : undefined
const query = ref(url?.state.value.q ?? props.q ?? '')

const discovery = computed(() => resolveDiscoveryUrl(props.discoveryUrl))
const linkButtons = computed(() => parseLinks(props.links))
const background = computed(() =>
  resolveBackground(
    props.backgroundImage,
    props.backgroundOverlay,
    document.baseURI,
  ),
)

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

const language = computed(() =>
  resolveLanguage(declared.value, navigator.languages),
)
const text = computed(() => discoveryMessages[language.value].searchElement)

const totals = ref<CatalogTotals>()
const apiUrl = computed(() => resolveApiUrl(props.apiUrl))
let counting: AbortController | undefined
watch(
  [apiUrl, () => props.hideHero],
  async ([api, hidden]) => {
    counting?.abort()
    totals.value = undefined
    if (!api || hidden) return
    const request = new AbortController()
    counting = request
    const counted = await fetchCatalogTotals(api, request.signal)
    if (!request.signal.aborted) totals.value = counted
  },
  { immediate: true },
)
onBeforeUnmount(() => counting?.abort())

const description = computed(() => {
  const counted = totals.value
  if (!counted) return text.value.descriptionNoCount
  return text.value.description
    .replace('{datasets}', formatNumber(counted.datasets, language.value))
    .replace(
      '{distributions}',
      formatNumber(counted.distributions, language.value),
    )
})

function submit() {
  const q = query.value.trim()
  const target = searchUrl(discovery.value, { q })
  const proceed = host?.dispatchEvent(
    new CustomEvent('odh-search', {
      detail: { url: target, q },
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  )
  if (proceed !== false) window.location.assign(target)
}

watch(query, () => {
  host?.dispatchEvent(
    new CustomEvent('odh-search-state', {
      detail: { q: query.value.trim() },
      bubbles: true,
      composed: true,
    }),
  )
})

// The host's address, or the page's, is followed; what the person typed keeps its spaces.
function follow(q: string) {
  if (q !== query.value.trim()) query.value = q
}
if (url) {
  // Over the budget the address stops following the element, not the element the address: the
  // text the person typed stays, though a refused write has left `url.state`.
  watch(
    () => url.state.value,
    (state) => {
      if (!url.overflow.value) follow(state.q)
    },
  )
  watch(query, (q) => {
    if (q.length <= queryMaxLength) url.set({ q })
  })
} else {
  watch(() => props.q ?? '', follow)
}
</script>

<template>
  <section
    class="band"
    :class="{ bare: hideHero, pictured: background }"
    :style="background && backgroundStyle(background)"
  >
    <div class="inner">
      <template v-if="!hideHero">
        <h1 class="title">{{ text.title }}</h1>
        <p class="description">{{ description }}</p>
      </template>
      <form class="search" role="search" @submit.prevent="submit">
        <label class="sr-only" :for="inputId">{{ text.label }}</label>
        <svg
          class="icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          :id="inputId"
          v-model="query"
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          :maxlength="queryMaxLength"
          :placeholder="text.placeholder"
        />
        <button type="submit">{{ text.submit }}</button>
      </form>
      <p v-if="url?.overflow.value" class="note" role="status">
        {{ text.urlOverflow }}
      </p>
      <ul v-if="linkButtons.length" class="links">
        <li v-for="(link, index) in linkButtons" :key="index">
          <a :href="link.href" :class="link.variant">{{ link.label }}</a>
        </li>
      </ul>
    </div>
  </section>
</template>

<style>
/*
 * Public properties, set on the element or on any ancestor:
 *   --odh-search-background   band behind everything, and the veil over its picture (#000)
 *   --odh-search-text         text on the band                (#fff)
 *   --odh-search-accent       Search button, focus ring       (#50742f)
 *   --odh-search-accent-text  text of the Search button       (#fff)
 *   --odh-search-accent-hover Search button under the pointer (#3d5a23)
 *   --odh-search-box-background  the search box               (#fff)
 *   --odh-search-box-text     text and icon in the box        (#1f2125)
 *   --odh-search-max-width    width of the content column     (54rem)
 *   --odh-search-primary-background / -text / -hover   primary link buttons (the accent colours)
 *   --odh-search-secondary-background / -text / -border / -hover   secondary link buttons
 *                             (#fff / #1f2125 / #1f2125 / #f3f3f3)
 */
:host {
  display: block;
  font-family: inherit;
}

.band {
  --pad-y: 3rem;
  --pad-x: 1rem;
  box-sizing: border-box;
  padding: var(--pad-y) var(--pad-x);
  background: var(--odh-search-background, #000);
  color: var(--odh-search-text, #fff);
  line-height: 1.44;
}

.band.bare {
  --pad-y: 1.5rem;
}

/* The band's colour stays under the picture, so the text keeps its contrast while it loads. */
.band.pictured {
  --veil: color-mix(
    in srgb,
    var(--odh-search-background, #000) var(--overlay),
    transparent
  );
  background-image: linear-gradient(var(--veil), var(--veil)), var(--image);
  background-position: center;
  background-size: cover;
}

.inner {
  max-width: var(--odh-search-max-width, 54rem);
  margin-inline: auto;
}

.title {
  margin: 0;
  font-size: 32px;
  font-weight: 700;
  line-height: 1.15;
  white-space: pre-line;
  overflow-wrap: break-word;
}

.description {
  max-width: 70ch;
  margin: 1.5rem 0 0;
  font-size: 16px;
}

.search {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 2rem;
  padding: 0.375rem;
  border: 1px solid #e3e4e7;
  border-radius: 4px;
  background: var(--odh-search-box-background, #fff);
  color: var(--odh-search-box-text, #1f2125);
}

.band.bare .search {
  margin-top: 0;
}

.search:focus-within {
  outline: 2px solid var(--odh-search-accent, #50742f);
  outline-offset: 2px;
}

.icon {
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  margin-left: 0.5rem;
  opacity: 0.7;
}

input[type='search'] {
  flex: 1;
  min-width: 0;
  min-height: 2.75rem;
  padding: 0 0.25rem;
  border: 0;
  outline: none;
  appearance: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 16px;
}

input::placeholder {
  color: inherit;
  opacity: 0.55;
}

button {
  flex: none;
  min-height: 2.875rem;
  padding: 0 1.25rem;
  border: 0;
  border-radius: 4px;
  background: var(--odh-search-accent, #50742f);
  color: var(--odh-search-accent-text, #fff);
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
}

button:hover {
  background: var(--odh-search-accent-hover, #3d5a23);
}

.links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin: 1.5rem 0 0;
  padding: 0;
  list-style: none;
}

/* The buttons of opendatahub-vue-design, size md: primary and secondary. */
.links a {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 2.5rem;
  padding: 0 0.875rem;
  border: 1px solid;
  border-radius: 4px;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.43;
  white-space: nowrap;
  text-decoration: none;
}

.links a.secondary {
  border-color: var(--odh-search-secondary-border, #1f2125);
  background: var(--odh-search-secondary-background, #fff);
  color: var(--odh-search-secondary-text, #1f2125);
}

.links a.secondary:hover {
  background: var(--odh-search-secondary-hover, #f3f3f3);
}

.links a.primary {
  border-color: var(
    --odh-search-primary-background,
    var(--odh-search-accent, #50742f)
  );
  background: var(
    --odh-search-primary-background,
    var(--odh-search-accent, #50742f)
  );
  color: var(--odh-search-primary-text, var(--odh-search-accent-text, #fff));
}

.links a.primary:hover {
  border-color: var(
    --odh-search-primary-hover,
    var(--odh-search-accent-hover, #3d5a23)
  );
  background: var(
    --odh-search-primary-hover,
    var(--odh-search-accent-hover, #3d5a23)
  );
}

.note {
  margin: 0.75rem 0 0;
  font-size: 14px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

button:focus-visible,
a:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}

@media (min-width: 640px) {
  .band {
    --pad-x: 1.5rem;
  }
}

@media (min-width: 768px) {
  .band {
    --pad-y: 4rem;
  }

  .title {
    font-size: 56px;
    line-height: 1.05;
  }

  .description,
  input[type='search'] {
    font-size: 20px;
  }
}

@media (min-width: 1024px) {
  .band {
    --pad-x: 2.5rem;
    --pad-y: 4.5rem;
  }
}

@media (prefers-reduced-motion: no-preference) {
  button,
  .links a {
    transition: background-color 0.15s;
  }
}
</style>
