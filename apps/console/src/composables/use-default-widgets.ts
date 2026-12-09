import { useMessages } from '@opendatahub/i18n/vue'
import { mailtoHref } from '@opendatahub/ui-shell'
import { useAppContext } from '../context.ts'
import { defaultWidgets } from '../dashboard/defaults.ts'

/**
 * The standard dashboard, built in the language the person reads when it is asked for. Its
 * addresses come from the environment: the documentation, and the help address a data request
 * is mailed to.
 */
export function useDefaultWidgets() {
  const { t } = useMessages()
  const { config } = useAppContext()
  return () =>
    defaultWidgets({
      usage: {
        title: t('dashboard.defaults.usage.title'),
        description: t('dashboard.defaults.usage.description'),
      },
      datasets: {
        title: t('dashboard.defaults.datasets.title'),
        description: t('dashboard.defaults.datasets.description'),
      },
      discover: {
        title: t('dashboard.defaults.discover.title'),
        description: t('dashboard.defaults.discover.description'),
      },
      docs: {
        title: t('dashboard.defaults.docs.title'),
        description: t('dashboard.defaults.docs.description'),
        label: t('dashboard.defaults.docs.label'),
        url: config.docsUrl,
      },
      request: {
        title: t('dashboard.defaults.request.title'),
        description: t('dashboard.defaults.request.description'),
        label: t('dashboard.defaults.request.label'),
        url: mailtoHref(
          config.helpEmail,
          t('dashboard.defaults.request.subject'),
        ),
      },
    })
}
