import 'opendatahub-vue-design/fonts.css'
import 'opendatahub-vue-design/tokens.css'
import 'opendatahub-vue-design/map.css'
import './assets/main.css'
import { createCatalogClient } from '@opendatahub/api'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { catalogPlugin } from '@opendatahub/catalog-ui/vue'
import { applyRobotsMeta, getConfig } from '@opendatahub/config'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { identityPlugin } from '@opendatahub/identity/vue'
import {
  appTourPlugin,
  createAppSession,
  whatsNewEntry,
} from '@opendatahub/ui-shell'
import { createApp } from 'vue'
import App from './App.vue'
import { configPlugin } from './composables/use-app-config.ts'
import { createAppRouter } from './router/index.ts'
import { whatsNew } from './tour/whats-new.ts'

const config = getConfig()
applyRobotsMeta(config)
const { controller, session, identity, checkSession } = createAppSession(
  config,
  { announceUnreachable: false },
)

const router = createAppRouter()

createApp(App, { config })
  .use(configPlugin(config))
  .use(createI18nPlugin(controller))
  .use(sessionPlugin(session))
  .use(identityPlugin(identity))
  .use(catalogPlugin(createCatalogClient(config)))
  .use(router)
  .use(
    appTourPlugin({
      app: 'discovery',
      config,
      router,
      locale: controller,
      tours: [whatsNew],
      entry: whatsNewEntry,
    }),
  )
  .mount('#app')

checkSession()
