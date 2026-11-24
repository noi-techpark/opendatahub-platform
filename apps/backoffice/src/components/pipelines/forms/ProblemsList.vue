<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { problemLabel, type MappedProblem } from './problems.ts'

const props = withDefaults(
  defineProps<{
    problems: MappedProblem[]
    // Null until the first answer arrives.
    valid: boolean | null
    pending?: boolean
    // The problems describe older text than the editor holds.
    stale?: boolean
    // Why validation itself could not run.
    failure?: string
  }>(),
  { pending: false, stale: false, failure: '' },
)

// Selecting a problem moves the canvas or the YAML pane to it.
const emit = defineEmits<{ select: [problem: MappedProblem] }>()

const { t } = useMessages()

const status = computed(() => {
  if (props.failure) {
    return t('backoffice.pipelines.forms.problems.unavailable', {
      reason: props.failure,
    })
  }
  if (props.valid === null) {
    return t('backoffice.pipelines.forms.problems.checking')
  }
  const count = props.problems.length
  const text =
    count === 0
      ? t('backoffice.pipelines.forms.problems.none')
      : count === 1
        ? t('backoffice.pipelines.forms.problems.one')
        : t('backoffice.pipelines.forms.problems.many', { count })
  return props.pending || props.stale
    ? t('backoffice.pipelines.forms.problems.again', { status: text })
    : text
})

function location(problem: MappedProblem): string {
  const path = problem.path || t('backoffice.pipelines.forms.problems.flow')
  if (problem.line === null) {
    return path
  }
  return problem.column === null
    ? t('backoffice.pipelines.forms.problems.atLine', {
        path,
        line: problem.line,
      })
    : t('backoffice.pipelines.forms.problems.atColumn', {
        path,
        line: problem.line,
        column: problem.column,
      })
}
</script>

<template>
  <section class="flex flex-col gap-2" aria-labelledby="problems-heading">
    <h3 id="problems-heading" class="text-body-lg font-bold">
      {{ t('backoffice.pipelines.forms.problems.title') }}
    </h3>
    <p
      class="text-body-sm"
      :class="failure ? 'text-danger' : 'text-ink-muted'"
      role="status"
    >
      {{ status }}
    </p>
    <ul
      v-if="problems.length > 0"
      class="divide-line border-line rounded-control flex flex-col divide-y border"
    >
      <li v-for="problem in problems" :key="problem.path + problem.message">
        <button
          type="button"
          class="hover:bg-surface-muted focus-visible:bg-surface-muted flex w-full flex-col gap-0.5 px-3 py-2 text-left"
          :class="{ 'opacity-60': stale }"
          @click="emit('select', problem)"
        >
          <span class="text-danger text-body-sm">
            <span class="sr-only"
              >{{ t('backoffice.pipelines.forms.error') }}: </span
            >{{ problemLabel(problem) }}
          </span>
          <span class="text-ink-muted text-caption font-mono">{{
            location(problem)
          }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>
