// Bounds and patterns the engine's validator enforces; the editor refuses what it would reject.
export const STEP_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
export const IDENT_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*$/

// The step types that write an enhancement slice named by their `slice` input.
export const SLICE_WRITERS: readonly string[] = [
  'catalog.enhancement',
  'catalog.schema',
]

// The writer of the flow's own slice, which must be a finally step so a failed run is recorded.
export const ENHANCEMENT_USES = 'catalog.enhancement'

export const RUN_OUTCOMES = ['succeeded', 'failed', 'stopped'] as const

export const REFERENCE_ROOTS = [
  'distribution',
  'dataset',
  'params',
  'run',
  'steps',
] as const

export const MAX_STEP_NAME = 80
export const MAX_STEPS = 100
export const MAX_FOREACH_NAME = 32

export interface Bounds {
  min: number
  max: number
}

export const BOUNDS = {
  timeoutSeconds: { min: 1, max: 21600 },
  retryMaxAttempts: { min: 1, max: 10 },
  retryBackoffSeconds: { min: 0, max: 86400 },
  concurrencyRuns: { min: 1, max: 256 },
  concurrencySteps: { min: 1, max: 64 },
  memoryMB: { min: 16, max: 8192 },
  cpuSeconds: { min: 1, max: 7200 },
  processes: { min: 1, max: 256 },
  outputMB: { min: 1, max: 20480 },
  forEachMaxParallel: { min: 1, max: 64 },
  forEachMaxItems: { min: 1, max: 500 },
} as const satisfies Record<string, Bounds>

export const DEFAULT_TIMEOUT_SECONDS = 600
export const DEFAULT_STEP_CONCURRENCY = 4
export const DEFAULT_FOREACH_PARALLEL = 4
export const DEFAULT_FOREACH_ITEMS = 50
