<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import type { MapClusterEvent } from 'opendatahub-vue-design/map'
import type { DetailAction } from '@opendatahub/catalog-ui'
import { computed } from 'vue'
import ActionLink from './ActionLink.vue'
import { fill } from './text.ts'
import type { MapText } from './text.ts'

export interface AreaGroup {
  layerId: string
  title: string
  count: number
  actions: DetailAction[]
}

const props = defineProps<{
  event: MapClusterEvent
  groups: AreaGroup[]
  text: MapText
}>()

const emit = defineEmits<{
  navigate: [action: DetailAction, event: MouseEvent]
  choose: [layerId: string | undefined, id: string]
}>()

const heading = computed(() =>
  fill(props.text.view.cluster, { count: props.event.count }),
)
const members = computed(() => (props.event.members ?? []).slice(0, 25))
</script>

<template>
  <div class="flex flex-col gap-3">
    <h3 class="text-ui font-bold">{{ heading }}</h3>
    <section
      v-for="group in groups"
      :key="group.layerId"
      class="flex flex-col gap-1"
    >
      <p class="text-body-sm font-bold">{{ group.title }}: {{ group.count }}</p>
      <ActionLink
        v-for="action in group.actions"
        :key="action.href"
        :action="action"
        @navigate="(a, e) => emit('navigate', a, e)"
      />
    </section>
    <ul
      v-if="members.length"
      class="divide-line -mx-1 max-h-48 divide-y overflow-auto"
    >
      <li v-for="member in members" :key="(member.layerId ?? '') + member.id">
        <Button
          size="sm"
          variant="ghost"
          block
          @click="emit('choose', member.layerId, member.id)"
        >
          {{ member.title }}
        </Button>
      </li>
    </ul>
  </div>
</template>
