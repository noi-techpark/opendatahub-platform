import 'opendatahub-vue-design/fonts.css'
import 'opendatahub-vue-design/tokens.css'
import './assets/main.css'
import { createIamClient } from '@opendatahub/api'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { getConfig } from '@opendatahub/config'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { identityPlugin } from '@opendatahub/identity/vue'
import {
  appTourPlugin,
  createAppSession,
  whatsNewEntry,
} from '@opendatahub/ui-shell'
import { createApp } from 'vue'
import App from './App.vue'
import { appContextPlugin } from './context.ts'
import { configureTrustedWidgets } from './dashboard/manifests.ts'
import { createAppRouter } from './router/index.ts'
import { whatsNewTour } from './tour/whats-new.ts'

const config = getConfig()
configureTrustedWidgets(config)
const { controller, session, identity, checkSession } = createAppSession(
  config,
  { announceUnreachable: true },
)

const router = createAppRouter()

createApp(App, { config })
  .use(createI18nPlugin(controller))
  .use(sessionPlugin(session))
  .use(identityPlugin(identity))
  .use(
    appContextPlugin({
      config,
      iam: createIamClient(config, { fetch: session.fetch }),
    }),
  )
  .use(router)
  .use(
    appTourPlugin({
      app: 'console',
      config,
      router,
      locale: controller,
      tours: [whatsNewTour(() => session.status.get())],
      entry: whatsNewEntry,
    }),
  )
  .mount('#app')

checkSession()
