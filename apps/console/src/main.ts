import 'opendatahub-vue-design/fonts.css'
import 'opendatahub-vue-design/tokens.css'
import './assets/main.css'
import { createIamClient } from '@opendatahub/api'
import { createSession, sessionOptions } from '@opendatahub/auth'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { getConfig } from '@opendatahub/config'
import { createLocale, uiLocales } from '@opendatahub/i18n'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { createIdentity } from '@opendatahub/identity'
import { identityPlugin } from '@opendatahub/identity/vue'
import { createApp } from 'vue'
import App from './App.vue'
import { appContextPlugin } from './context.ts'
import { configureTrustedWidgets } from './dashboard/manifests.ts'
import { createAppRouter } from './router/index.ts'

const config = getConfig()
configureTrustedWidgets(config)
const controller = createLocale()
const session = createSession(
  sessionOptions(config, {
    authorizeParams: () => ({ ui_locales: uiLocales(controller.get()) }),
  }),
)
const identity = createIdentity({ session, config })

// True when the page is being left for Keycloak to re-establish a session; nothing to mount then.
if (!(await session.restore())) {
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
    .use(createAppRouter(session))
    .mount('#app')
}
