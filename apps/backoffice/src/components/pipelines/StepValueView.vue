<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { Download } from '@lucide/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { reactive } from 'vue'
import { errorText } from '../../api/error-text.ts'
import type { FileRef, StepValue } from '../../composables/engine-types.ts'
import {
  DownloadLinkMissing,
  downloadStepFile,
  loadStepSample,
} from '../../composables/use-engine.ts'
import { shortHash } from '../../format.ts'
import { fileTarget, type FileSide } from './engine.ts'
import { useRunFormat } from './use-run-format.ts'

const props = defineProps<{
  name: string
  value: StepValue
  runId: string
  stepId: string
  // The section the value is listed in: an input is the step's own file unless its sample URL says otherwise.
  side?: FileSide
  // The entry of a forEach step the value belongs to.
  item?: number
  canDownload: boolean
}>()

const { t } = useMessages()
const { bytes, number } = useRunFormat()
const area = 'backoffice.pipelines.steps.io'

const sample = reactive({ text: '', error: '', loading: false, shown: false })
const download = reactive({ error: '', loading: false })

function failure(error: unknown) {
  return error instanceof DownloadLinkMissing
    ? t(`${area}.noLink`)
    : errorText(error, t)
}

function target(file: FileRef) {
  return fileTarget(file, {
    stepId: props.stepId,
    output: props.name,
    ...(props.side === 'input' ? { side: props.side } : {}),
    ...(props.item !== undefined ? { item: props.item } : {}),
  })
}

async function showSample(file: FileRef) {
  if (sample.shown) {
    sample.shown = false
    return
  }
  sample.loading = true
  sample.error = ''
  try {
    const { stepId, output, side, item } = target(file)
    sample.text = await loadStepSample(props.runId, stepId, output, 20, {
      side,
      item,
    })
    sample.shown = true
  } catch (error) {
    sample.error = failure(error)
  } finally {
    sample.loading = false
  }
}

async function save(file: FileRef) {
  download.loading = true
  download.error = ''
  try {
    const { stepId, output, side, item } = target(file)
    await downloadStepFile(props.runId, stepId, output, file.name, {
      side,
      item,
    })
  } catch (error) {
    download.error = failure(error)
  } finally {
    download.loading = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <template v-if="value.file">
      <p class="text-body-sm">
        <span class="font-mono">{{ value.file.name }}</span>
        <span class="text-ink-muted">
          , {{ bytes(value.file.size) }}
          <template v-if="value.file.lines !== undefined"
            >,
            {{ t(`${area}.fileLines`, { lines: number(value.file.lines) }) }}
          </template>
          , {{ value.file.mediaType }}, sha256
          <span class="font-mono">{{ shortHash(value.file.sha256) }}</span>
        </span>
      </p>
      <p v-if="value.file.expired" class="text-ink-muted text-body-sm">
        {{ t(`${area}.fileExpired`) }}
      </p>
      <div v-else-if="canDownload" class="flex flex-wrap gap-2">
        <Button
          size="xs"
          :disabled="sample.loading"
          :aria-expanded="sample.shown"
          :aria-label="
            sample.shown
              ? t(`${area}.hideSampleAria`, { name })
              : t(`${area}.showSampleAria`, { name })
          "
          @click="showSample(value.file)"
        >
          {{ sample.shown ? t(`${area}.hideSample`) : t(`${area}.showSample`) }}
        </Button>
        <Button
          size="xs"
          :disabled="download.loading"
          :aria-label="t(`${area}.downloadAria`, { name })"
          @click="save(value.file)"
        >
          <template #leading
            ><Download class="size-4" aria-hidden="true"
          /></template>
          {{ t(`${area}.download`) }}
        </Button>
      </div>
      <p v-else class="text-ink-muted text-body-sm">
        {{ t(`${area}.needsOperator`) }}
      </p>
      <p
        v-if="sample.error || download.error"
        class="text-danger text-body-sm"
        role="alert"
      >
        {{ sample.error || download.error }}
      </p>
      <pre
        v-if="sample.shown"
        tabindex="0"
        class="border-line bg-surface-muted text-caption rounded-control max-h-64 overflow-auto border p-2 font-mono"
        :aria-label="t(`${area}.firstLines`, { name })"
        >{{ sample.text }}</pre>
    </template>
    <template v-else>
      <pre
        tabindex="0"
        class="border-line bg-surface-muted text-caption rounded-control max-h-64 overflow-auto border p-2 font-mono"
        >{{
          typeof value.value === 'string'
            ? value.value
            : JSON.stringify(value.value, null, 2)
        }}</pre>
      <p v-if="value.truncated" class="text-ink-muted text-body-sm">
        {{ t(`${area}.truncated`) }}
      </p>
    </template>
  </div>
</template>
