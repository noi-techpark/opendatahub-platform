<script setup lang="ts">
import { focusRing } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { useRoles } from '../composables/use-roles.ts'
import { navGroups } from '../navigation/sections.ts'

const { t } = useMessages()
const route = useRoute()
const { roles } = useRoles()

// The groups are what the account layout's sidebar takes; until the shell hosts them, they are
// listed above the page, and the page gets the padding the account shell's content area has.
const groups = computed(() => navGroups(roles.value, route.path, t))
</script>

<template>
  <nav
    v-if="groups.length"
    :aria-label="t('backoffice.catalog.navigationLabel')"
    class="border-line border-b px-4 sm:px-6 lg:px-10"
  >
    <ul class="flex gap-x-8 overflow-x-auto">
      <template v-for="group in groups" :key="group.id">
        <li
          v-for="item in group.items"
          :key="item.id"
          class="shrink-0"
          :title="group.label"
        >
          <RouterLink
            :to="item.to as string"
            :aria-current="item.current ? 'page' : undefined"
            :class="[
              'text-ui min-h-touch inline-flex items-center whitespace-nowrap border-b-2 pt-1 font-semibold',
              item.current
                ? 'border-accent text-ink'
                : 'text-ink-muted hover:text-ink border-transparent',
              focusRing,
            ]"
          >
            {{ item.label }}
          </RouterLink>
        </li>
      </template>
    </ul>
  </nav>
  <div class="px-4 py-6 sm:px-6 md:py-9 lg:px-10">
    <RouterView />
  </div>
</template>
