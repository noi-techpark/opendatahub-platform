import '@odh/design-system/fonts.css'
import '@odh/design-system/tokens.css'
import './assets/main.css'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { identityPlugin } from '@opendatahub/identity/vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createApp } from 'vue'
import App from './App.vue'
import { createAppRouter } from './router/index.ts'
import { config, identity, locale, session } from './session.ts'

const queryClient = new QueryClient()
// What one person loaded is never shown to the next.
session.onEnd(() => queryClient.clear())

// True when the page is being left for Keycloak to re-establish a session; nothing to mount then.
if (!(await session.restore())) {
  createApp(App, { config })
    .use(createI18nPlugin(locale))
    .use(sessionPlugin(session))
    .use(identityPlugin(identity))
    .use(VueQueryPlugin, { queryClient })
    .use(createAppRouter(session, identity))
    .mount('#app')
}
