import 'opendatahub-vue-design/fonts.css'
import 'opendatahub-vue-design/tokens.css'
import './assets/main.css'
import { sessionPlugin } from '@opendatahub/auth/vue'
import { createI18nPlugin } from '@opendatahub/i18n/vue'
import { identityPlugin } from '@opendatahub/identity/vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createApp } from 'vue'
import App from './App.vue'
import { createAppRouter, isNavigating } from './router/index.ts'
import { reloadOnce } from './router/reload.ts'
import { config, identity, locale, session } from './session.ts'
import { followSession } from './session-queries.ts'

const router = createAppRouter(session, identity)

// A file of a view that could not be fetched (a network change, a deploy replacing the files)
// is loaded again by loading the page again, once.
window.addEventListener('vite:preloadError', (event) => {
  // A route's file that fails during a navigation is the router's to handle.
  if (isNavigating(router)) return
  const path = `${window.location.pathname}${window.location.search}`
  if (reloadOnce(path)) {
    event.preventDefault()
    window.location.assign(path)
  }
})

const queryClient = new QueryClient()
followSession(session, queryClient)

// True when the page is being left for Keycloak to re-establish a session; nothing to mount then.
if (!(await session.restore())) {
  createApp(App, { config })
    .use(createI18nPlugin(locale))
    .use(sessionPlugin(session))
    .use(identityPlugin(identity))
    .use(VueQueryPlugin, { queryClient })
    .use(router)
    .mount('#app')
}
