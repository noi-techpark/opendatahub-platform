<script setup lang="ts">
import {
  ActionMenu,
  Avatar,
  Button,
  type ActionMenuItem,
} from '@odh/design-system'
import type { AppConfig } from '@opendatahub/config'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useUserMenu } from './use-user-menu.ts'

const props = defineProps<{
  /** `bar` is the header on large screens, `menu` the stacked list in the small-screen drawer. */
  placement: 'bar' | 'menu'
  config: Pick<AppConfig, 'iamUrl'>
  navigate: (url: string) => void
}>()

const { t } = useMessages()
const menu = useUserMenu(props)

const toolPrefix = 'tool:'

const items = computed<ActionMenuItem[]>(() => [
  ...menu.tools.value.map((tool) => ({
    value: `${toolPrefix}${tool.id}`,
    label: tool.label,
  })),
  {
    value: 'account',
    label: t('shell.userMenu.account'),
    separated: menu.tools.value.length > 0,
  },
  { value: 'signOut', label: t('common.signOut'), separated: true },
])

function select(value: string): void {
  if (value === 'signOut') {
    menu.signOut()
  } else if (value === 'account') {
    menu.openAccount()
  } else {
    const tool = menu.tools.value.find(
      (candidate) => `${toolPrefix}${candidate.id}` === value,
    )
    if (tool) menu.open(tool.url)
  }
}
</script>

<template>
  <Button
    v-if="!menu.signedIn.value"
    variant="primary"
    :block="placement === 'menu'"
    @click="menu.signIn()"
  >
    {{ t('common.signIn') }}
  </Button>

  <div v-else-if="placement === 'bar'" class="flex items-center gap-2">
    <Avatar :initials="menu.initials.value" size="sm" />
    <span class="text-ui" data-testid="user-name">{{ menu.name.value }}</span>
    <ActionMenu
      :label="t('shell.userMenu.label')"
      :items="items"
      orientation="horizontal"
      @select="select"
    />
  </div>

  <nav
    v-else
    :aria-label="t('shell.userMenu.label')"
    class="flex flex-col gap-2"
  >
    <p class="text-ui mt-2 font-bold" data-testid="user-name">
      {{ t('shell.userMenu.signedInAs', { name: menu.name.value }) }}
    </p>
    <template v-if="menu.tools.value.length > 0">
      <p class="text-eyebrow text-ink-muted mt-2 uppercase">
        {{ t('shell.userMenu.tools') }}
      </p>
      <ul class="flex flex-col gap-1">
        <li v-for="tool in menu.tools.value" :key="tool.id">
          <Button variant="ghost" block :href="tool.url">{{
            tool.label
          }}</Button>
        </li>
      </ul>
    </template>
    <Button variant="ghost" block :href="config.iamUrl">
      {{ t('shell.userMenu.account') }}
    </Button>
    <Button variant="secondary" block @click="menu.signOut()">
      {{ t('common.signOut') }}
    </Button>
  </nav>
</template>
