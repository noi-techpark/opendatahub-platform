import { useMessages } from '@opendatahub/i18n/vue'
import { useAppContext } from '../context.ts'
import { starterOptions } from '../dashboard/starters.ts'
import type { WidgetManifest } from '../dashboard/types.ts'

/**
 * The options a widget starts with, with the placeholder words of a layout widget in the
 * person's language: what they type after that is theirs and is never translated. The link
 * starts at the website of the environment the console runs in.
 */
export function useStarterOptions() {
  const { t } = useMessages()
  const { config } = useAppContext()
  return (manifest: WidgetManifest) =>
    starterOptions(manifest, {
      'console.link': { url: config.appUrls.website },
      'console.section-title': {
        title: t('dashboard.starters.sectionTitle'),
      },
      'console.text': { text: t('dashboard.starters.text') },
    })
}
