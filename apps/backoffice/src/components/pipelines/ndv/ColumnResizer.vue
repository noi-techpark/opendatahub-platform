<script setup lang="ts">
const props = defineProps<{
  label: string
  // Pixels the column to the left (or right) has now.
  value: number
  min: number
  max: number
  // The column sits on the right of the handle, so a drag to the right makes it smaller.
  inverse?: boolean
}>()
const emit = defineEmits<{ resize: [value: number] }>()

const STEP = 24

function clamp(value: number) {
  return Math.min(props.max, Math.max(props.min, value))
}

function onPointerDown(event: PointerEvent) {
  const start = event.clientX
  const origin = props.value
  const sign = props.inverse ? -1 : 1
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture?.(event.pointerId)
  const move = (next: PointerEvent) =>
    emit('resize', clamp(origin + sign * (next.clientX - start)))
  const stop = () => {
    target.removeEventListener('pointermove', move)
    target.removeEventListener('pointerup', stop)
    target.removeEventListener('pointercancel', stop)
  }
  target.addEventListener('pointermove', move)
  target.addEventListener('pointerup', stop)
  target.addEventListener('pointercancel', stop)
}

function onKeydown(event: KeyboardEvent) {
  const sign = props.inverse ? -1 : 1
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    emit('resize', clamp(props.value - sign * STEP))
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    emit('resize', clamp(props.value + sign * STEP))
  }
}
</script>

<template>
  <div
    role="separator"
    aria-orientation="vertical"
    tabindex="0"
    class="column-resizer bg-line hover:bg-accent focus-visible:bg-accent w-1.5 cursor-col-resize touch-none"
    :aria-label="label"
    :aria-valuenow="Math.round(value)"
    :aria-valuemin="min"
    :aria-valuemax="max"
    @pointerdown.prevent="onPointerDown"
    @keydown="onKeydown"
  ></div>
</template>
