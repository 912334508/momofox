<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useVueFlow } from '@vue-flow/core'

const FLOW_ID = 'filmflow-canvas'

const props = defineProps<{
  width: number
  height: number
  minWidth?: number
  minHeight?: number
  maxWidth?: number
  maxHeight?: number
}>()

const emit = defineEmits<{
  resize: [size: { width: number; height: number }]
  resizeEnd: [size: { width: number; height: number }]
}>()

const { t } = useI18n()
const { viewport } = useVueFlow(FLOW_ID)
const resizing = ref(false)

let startX = 0
let startY = 0
let startW = 0
let startH = 0

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

function onPointerDown(ev: PointerEvent) {
  ev.preventDefault()
  ev.stopPropagation()
  resizing.value = true
  startX = ev.clientX
  startY = ev.clientY
  startW = props.width
  startH = props.height
  ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
}

function onPointerMove(ev: PointerEvent) {
  if (!resizing.value) return
  const zoom = viewport.value?.zoom || 1
  const dx = (ev.clientX - startX) / zoom
  const dy = (ev.clientY - startY) / zoom
  const next = {
    width: clamp(
      Math.round(startW + dx),
      props.minWidth ?? 200,
      props.maxWidth ?? 960,
    ),
    height: clamp(
      Math.round(startH + dy),
      props.minHeight ?? 120,
      props.maxHeight ?? 820,
    ),
  }
  emit('resize', next)
}

function onPointerUp(ev: PointerEvent) {
  if (!resizing.value) return
  resizing.value = false
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  const zoom = viewport.value?.zoom || 1
  const dx = (ev.clientX - startX) / zoom
  const dy = (ev.clientY - startY) / zoom
  emit('resizeEnd', {
    width: clamp(
      Math.round(startW + dx),
      props.minWidth ?? 200,
      props.maxWidth ?? 960,
    ),
    height: clamp(
      Math.round(startH + dy),
      props.minHeight ?? 120,
      props.maxHeight ?? 820,
    ),
  })
}

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
})
</script>

<template>
  <button
    type="button"
    class="ff-node-resize nodrag nopan nowheel"
    :class="{ active: resizing }"
    :title="t('canvas.resizeNode')"
    :aria-label="t('canvas.resizeNode')"
    @pointerdown="onPointerDown"
    @click.stop
    @dblclick.stop
  />
</template>

<style scoped>
.ff-node-resize {
  position: absolute;
  right: 4px;
  bottom: 4px;
  width: 16px;
  height: 16px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background:
    linear-gradient(
      135deg,
      transparent 0 46%,
      color-mix(in srgb, var(--text) 45%, transparent) 48% 52%,
      transparent 54% 70%,
      color-mix(in srgb, var(--text) 55%, transparent) 72% 76%,
      transparent 78% 100%
    );
  cursor: nwse-resize;
  z-index: 6;
  opacity: 0;
  transition: opacity 0.15s;
}
.ff-node-resize.active {
  opacity: 1;
}
</style>
