<script setup lang="ts">
import { UserMenu } from '@odh/design-system'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useUserMenu } from './use-user-menu.ts'

const props = defineProps<{
  /** `bar` is the header on large screens, `menu` the stacked list in the small-screen drawer. */
  placement: 'bar' | 'menu'
  config: Pick<AppConfig, 'iamUrl'>
}>()

const { t } = useMessages()
const menu = useUserMenu()
const user = computed(() =>
  menu.signedIn.value
    ? { name: menu.name.value, initials: menu.initials.value }
    : undefined,
)
</script>

<template>
  <UserMenu
    :placement="props.placement"
    :user="user"
    :tools="menu.tools.value"
    :account-href="config.iamUrl"
    :sign-in-label="t('common.signIn')"
    :sign-out-label="t('common.signOut')"
    :account-label="t('shell.userMenu.account')"
    :menu-label="t('shell.userMenu.label')"
    :tools-label="t('shell.userMenu.tools')"
    :signed-in-label="t('shell.userMenu.signedInAs', { name: menu.name.value })"
    @sign-in="menu.signIn()"
    @sign-out="menu.signOut()"
  />
</template>
