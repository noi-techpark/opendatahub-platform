<script setup lang="ts">
import type { RailSide } from '../../ui/rail.ts'
import { X } from '@lucide/vue'
import { Alert, Button, IconButton } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { mailtoHref } from '@opendatahub/ui-shell'
import { computed } from 'vue'
import type { AddFlow, Problem } from '../../composables/use-add-flow.ts'
import { useAppContext } from '../../context.ts'
import RailHeader from './RailHeader.vue'
import RailSheet from './RailSheet.vue'

defineProps<{
  flow: AddFlow
  problem: Problem
  side: RailSide
  headingId: string
}>()

const { t } = useMessages()
const { config } = useAppContext()

const requestHref = computed(() =>
  mailtoHref(config.helpEmail, t('dashboard.pin.requestSubject')),
)
</script>

<template>
  <RailSheet :side="side" :minimized="false" :labelledby="headingId">
    <template #header>
      <RailHeader :id="headingId">
        {{ problem.title }}
        <template v-if="problem.tool" #source>
          <span>{{
            t('dashboard.rail.source.tool', {
              tool: t(`dashboard.pin.tools.${problem.tool}` as MessageKey),
            })
          }}</span>
        </template>
        <template #actions>
          <IconButton
            :label="t('dashboard.rail.close')"
            size="md"
            @click="flow.close()"
          >
            <X class="size-5" aria-hidden="true" />
          </IconButton>
        </template>
      </RailHeader>
    </template>
    <div class="flex flex-col gap-4" data-testid="rail-problem">
      <Alert tone="warning">{{ problem.text }}</Alert>
      <div v-if="problem.request">
        <Button size="sm" :href="requestHref">{{
          t('dashboard.host.requestAccess')
        }}</Button>
      </div>
    </div>
    <template #footer>
      <div class="flex items-center justify-end gap-3">
        <Button variant="ghost" @click="flow.close()">{{
          t('dashboard.rail.close')
        }}</Button>
        <Button v-if="problem.browse" @click="flow.start()">{{
          t('dashboard.rail.browse')
        }}</Button>
      </div>
    </template>
  </RailSheet>
</template>
