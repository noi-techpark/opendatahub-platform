<script setup lang="ts">
import { Button, Drawer, Modal, useMediaQuery } from 'opendatahub-vue-design'
import type { Options } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import { manifestById } from '../../dashboard/manifests.ts'
import type { PlacedWidget } from '../../dashboard/types.ts'
import WidgetConfigure from './WidgetConfigure.vue'

const props = defineProps<{
  configuring?: PlacedWidget
  leaving: boolean
}>()

const emit = defineEmits<{
  apply: [options: Options]
  reset: []
  keepEditing: []
  leave: []
  closeConfigure: []
}>()

const resetOpen = defineModel<boolean>('reset', { required: true })

const { t } = useMessages()
const text = useManifestText()
const wide = useMediaQuery('(min-width: 640px)')

const configureTitle = computed(() => {
  const manifest = props.configuring && manifestById(props.configuring.type)
  return manifest
    ? t('dashboard.configure.title', { title: text.title(manifest) })
    : t('dashboard.configure.titleFallback')
})
</script>

<template>
  <Drawer
    :open="configuring !== undefined"
    :title="configureTitle"
    :close-label="t('common.close')"
    :side="wide ? 'right' : 'bottom'"
    size="lg"
    @update:open="(open) => !open && emit('closeConfigure')"
  >
    <WidgetConfigure
      v-if="configuring"
      :widget="configuring"
      @apply="(options) => emit('apply', options)"
      @close="emit('closeConfigure')"
    />
  </Drawer>

  <Modal
    v-model:open="resetOpen"
    :title="t('dashboard.reset.title')"
    :description="t('dashboard.reset.description')"
    :close-label="t('common.close')"
    size="sm"
  >
    <template #footer>
      <Button variant="ghost" @click="resetOpen = false">{{
        t('dashboard.reset.cancel')
      }}</Button>
      <Button variant="danger" @click="emit('reset')">{{
        t('dashboard.reset.confirm')
      }}</Button>
    </template>
  </Modal>

  <Modal
    :open="leaving"
    :title="t('dashboard.leave.title')"
    :description="t('dashboard.leave.description')"
    :close-label="t('common.close')"
    size="sm"
    @update:open="(open) => !open && emit('keepEditing')"
  >
    <template #footer>
      <Button variant="ghost" @click="emit('keepEditing')">{{
        t('dashboard.leave.keep')
      }}</Button>
      <Button variant="danger" @click="emit('leave')">{{
        t('dashboard.leave.leave')
      }}</Button>
    </template>
  </Modal>
</template>
