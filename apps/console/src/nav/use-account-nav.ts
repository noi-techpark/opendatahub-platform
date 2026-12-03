import { House } from '@lucide/vue'
import type { AccountNavGroup, AccountNavItem } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { useApps } from '@opendatahub/identity/vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { badgeOf } from '../format/wordmark.ts'
import { sectionPaths, sections, type Section } from './sections.ts'

const isSection = (value: unknown): value is Section =>
  (sections as readonly unknown[]).includes(value)

/** The account sidebar of the mockup: the dashboard, the person's tools, then the administration. */
export function useAccountNav() {
  const { t } = useMessages()
  const route = useRoute()
  const apps = useApps()

  // A page that is no section, such as the not-found page, marks no item.
  const current = computed<Section | null>(() =>
    isSection(route.meta.section) ? route.meta.section : null,
  )

  const labels = computed<Record<Section, string>>(() => ({
    overview: t('console.nav.overview'),
    profile: t('console.nav.profile'),
    credentials: t('console.nav.credentials'),
  }))

  function item(
    section: Section,
    extra: Partial<AccountNavItem> = {},
  ): AccountNavItem {
    return {
      id: section,
      label: labels.value[section],
      to: sectionPaths[section],
      current: current.value === section,
      ...extra,
    }
  }

  const groups = computed<AccountNavGroup[]>(() => {
    const tools = (apps.data.value ?? []).map((tool) => ({
      id: tool.id,
      label: tool.label,
      href: tool.url,
      external: true,
      badge: badgeOf(tool.label),
    }))
    return [
      { id: 'main', items: [item('overview', { icon: House })] },
      ...(tools.length > 0
        ? [{ id: 'tools', label: t('console.nav.tools'), items: tools }]
        : []),
      {
        id: 'admin',
        label: t('console.nav.admin'),
        items: [item('profile'), item('credentials')],
      },
    ]
  })

  return {
    groups,
    currentLabel: computed(() =>
      current.value ? labels.value[current.value] : t('shell.header.account'),
    ),
  }
}
