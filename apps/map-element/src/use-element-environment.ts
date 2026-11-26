import { mapElementMessages } from '@opendatahub/i18n'
import { computed, onBeforeUnmount, onMounted, ref, useHost, watch } from 'vue'
import { optionNames, resolveOptions } from './options.ts'
import { resolveLanguage } from './text.ts'

export interface ElementProps {
  config?: unknown
  lang?: string
  fetcher?: typeof fetch
}

/**
 * What the element knows about where it lives: its options (single attributes under the `config`),
 * the language it declares or inherits, the `fetch` it was given, and the events it sends from its
 * host. Nothing here reads the catalog.
 */
export function useElementEnvironment(props: ElementProps) {
  const host = useHost()

  const declared = ref<string | null>(null)
  const readLanguage = () => {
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
    resolveLanguage(props.lang ?? declared.value, navigator.languages),
  )
  const text = computed(() => mapElementMessages[language.value])

  const options = computed(
    () =>
      resolveOptions(
        Object.fromEntries(
          optionNames.map((name) => [
            name,
            (props as Record<string, unknown>)[name],
          ]),
        ),
        props.config,
      ).options,
  )
  const fetcher = computed<typeof fetch>(
    () => props.fetcher ?? ((input, init) => fetch(input, init)),
  )

  function emit(name: string, detail?: unknown, cancelable = false) {
    return (
      host?.dispatchEvent(
        new CustomEvent(name, {
          detail,
          bubbles: true,
          composed: true,
          cancelable,
        }),
      ) ?? true
    )
  }
  const widgetEvent = (name: string, detail?: unknown) =>
    emit(`odh-widget-${name}`, detail)

  // The details panel is hidden by a rule of the shadow root that keys on the host's attribute.
  watch(
    () => options.value.detail,
    (detail) => host?.setAttribute('data-detail', detail),
    { immediate: true },
  )

  return { host, language, text, options, fetcher, emit, widgetEvent }
}
