<script setup lang="ts">
import {
  AccountShell,
  SiteShell,
  type AccountNavGroup,
  type NavItem,
} from 'opendatahub-vue-design'
import { useSession } from '@opendatahub/auth/vue'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, provide } from 'vue'
import { mailtoHref } from '../mailto.ts'
import { useLocaleSync } from '../locale/use-locale-sync.ts'
import EnvironmentBadge from './EnvironmentBadge.vue'
import ErrorBoundary from './ErrorBoundary.vue'
import HeaderActions from './HeaderActions.vue'
import SessionExpired from './SessionExpired.vue'
import SessionNotice from './SessionNotice.vue'
import { iamWaitKey } from './iam-wait.ts'
import AppTourLayer from '../tour/AppTourLayer.vue'
import { useHeaderUser } from './use-header-user.ts'

const props = withDefaults(
  defineProps<{
    /**
     * `site` is the public frame, `account` the signed-in area with the account sidebar. An
     * anonymous visitor always gets the site frame, which has the Log in and Register buttons.
     */
    layout?: 'site' | 'account'
    /** Already translated; shown under the brand in the wordmark. */
    appName: string
    config: Pick<
      AppConfig,
      'badge' | 'iamUrl' | 'appUrls' | 'helpEmail' | 'ssoTimeoutMs'
    >
    navItems?: NavItem[]
    /** Clears a failure shown in the main region when it changes; the router's full path. */
    resetKey?: string | number
    /** The `account` layout's sidebar, as the design system's `AccountNav` takes it. */
    groups?: AccountNavGroup[]
    /** The `account` layout's current section, the label of the button that opens the sidebar. */
    currentLabel?: string
    /**
     * Where the avatar menu's Profile leads; the console's profile page by default. The console
     * itself passes its own path, which its router follows without a page load.
     */
    accountHref?: string
    /**
     * Adds a Console button beside the avatar of a signed-in person in the `site` frame, which
     * leads to the console of the environment; the apps whose frame already is the console leave it.
     */
    withConsoleLink?: boolean
    /** Adds "What's new" to the header while the environment has tours. */
    withTourEntry?: boolean
  }>(),
  {
    layout: 'site',
    navItems: () => [],
    resetKey: undefined,
    groups: () => [],
    currentLabel: '',
    accountHref: undefined,
    withConsoleLink: false,
    withTourEntry: false,
  },
)

defineSlots<{
  default?: () => unknown
  /** The bottom of the `account` layout's sidebar. */
  'nav-footer'?: (props: { close: () => void }) => unknown
  /** The app's own notices above the page, after the session's. */
  notices?: () => unknown
}>()

const { t } = useMessages()
const session = useSession()
const language = useLocaleSync(props.config)
provide(iamWaitKey, props.config.ssoTimeoutMs)
const person = useHeaderUser(props.config.ssoTimeoutMs)
const requestHref = computed(() =>
  mailtoHref(props.config.helpEmail, t('shell.header.requestSubject')),
)
const profileHref = computed(
  () => props.accountHref ?? `${props.config.appUrls.console}/profile`,
)
const useAccountFrame = computed(
  () => props.layout === 'account' && person.signedIn.value,
)
</script>

<template>
  <AccountShell
    v-if="useAccountFrame && person.user.value"
    :product-name="appName"
    :nav-items="navItems"
    :user="person.user.value"
    :groups="groups"
    :current-label="currentLabel"
    :account-href="profileHref"
    :account-label="t('shell.header.account')"
    :sign-out-label="t('common.signOut')"
    :profile-label="t('shell.header.profile')"
    :close-label="t('common.close')"
    :logo-alt="t('shell.brand')"
    :logo-href="config.appUrls.website"
    :menu-label="t('shell.navigation.menu')"
    :nav-label="t('shell.navigation.label')"
    :skip-label="t('shell.navigation.skipToContent')"
    :sidebar-label="t('shell.header.account')"
    @sign-out="session.signOut()"
  >
    <template v-if="config.badge" #environment>
      <EnvironmentBadge :badge="config.badge" />
    </template>
    <template #header-actions="{ placement, close }">
      <HeaderActions
        :placement="placement"
        :close="close"
        :tour-entry="withTourEntry"
        :signed-in="true"
        :request-href="requestHref"
      />
    </template>
    <template v-if="$slots['nav-footer']" #nav-footer="{ close }">
      <slot name="nav-footer" :close="close" />
    </template>
    <template #notices>
      <SessionNotice
        :language-save-failed="language.saveFailed.value"
        @retry-language="language.retry()"
      />
      <SessionExpired />
      <slot name="notices" />
    </template>
    <ErrorBoundary :reset-key="resetKey" framed>
      <slot />
    </ErrorBoundary>
    <AppTourLayer />
  </AccountShell>

  <SiteShell
    v-else
    :product-name="appName"
    :nav-items="navItems"
    :user="person.user.value"
    :account-href="profileHref"
    :account-label="t('shell.header.account')"
    :sign-out-label="t('common.signOut')"
    :profile-label="t('shell.header.profile')"
    :close-label="t('common.close')"
    :logo-alt="t('shell.brand')"
    :logo-href="config.appUrls.website"
    :menu-label="t('shell.navigation.menu')"
    :nav-label="t('shell.navigation.label')"
    :skip-label="t('shell.navigation.skipToContent')"
    :request-link="{
      label: t('shell.header.sendRequest'),
      href: requestHref,
    }"
    :sign-in-link="{ label: t('shell.header.logIn') }"
    :register-link="{ label: t('shell.header.register') }"
    @sign-out="session.signOut()"
    @sign-in="session.signIn()"
    @register="session.register()"
  >
    <template v-if="config.badge" #environment>
      <EnvironmentBadge :badge="config.badge" />
    </template>
    <template #header-actions="{ placement, close }">
      <HeaderActions
        :placement="placement"
        :close="close"
        :tour-entry="withTourEntry"
        :signed-in="person.signedIn.value"
        :console-href="withConsoleLink ? config.appUrls.console : undefined"
      />
    </template>
    <template #notices>
      <SessionNotice
        :language-save-failed="language.saveFailed.value"
        @retry-language="language.retry()"
      />
      <SessionExpired />
      <slot name="notices" />
    </template>
    <ErrorBoundary :reset-key="resetKey">
      <slot />
    </ErrorBoundary>
    <AppTourLayer />
  </SiteShell>
</template>
