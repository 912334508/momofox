<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useVueFlow } from '@vue-flow/core'
import { FF_RESIZING_CLASS } from '@/canvas/floatLayout'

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
let activePointerId: number | null = null
let captureEl: HTMLElement | null = null
let rafId = 0
let pending: { width: number; height: number } | null = null

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

function nextSize(clientX: number, clientY: number) {
  const zoom = viewport.value?.zoom || 1
  const dx = (clientX - startX) / zoom
  const dy = (clientY - startY) / zoom
  return {
    width: clamp(
      Math.round(startW + dx),
      props.minWidth ?? 200,
      props.maxWidth ?? 1200,
    ),
    height: clamp(
      Math.round(startH + dy),
      props.minHeight ?? 120,
      props.maxHeight ?? 900,
    ),
  }
}

function flushPending() {
  rafId = 0
  if (!pending) return
  emit('resize', pending)
}

function onPointerMove(ev: PointerEvent) {
  if (!resizing.value) return
  if (activePointerId != null && ev.pointerId !== activePointerId) return
  ev.preventDefault()
  pending = nextSize(ev.clientX, ev.clientY)
  if (!rafId) rafId = requestAnimationFrame(flushPending)
}

function cleanupListeners(notify = false) {
  document.removeEventListener('pointermove', onPointerMove, true)
  document.removeEventListener('pointerup', onPointerUp, true)
  document.removeEventListener('pointercancel', onPointerUp, true)
  document.body.classList.remove(FF_RESIZING_CLASS)
  document.body.style.removeProperty('cursor')
  document.body.style.removeProperty('user-select')
  if (notify) window.dispatchEvent(new Event('ff-node-resized'))
}

function onPointerUp(ev: PointerEvent) {
  if (!resizing.value) return
  if (activePointerId != null && ev.pointerId !== activePointerId) return
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  const size = pending ?? nextSize(ev.clientX, ev.clientY)
  pending = null
  resizing.value = false
  activePointerId = null
  cleanupListeners(true)
  try {
    captureEl?.releasePointerCapture(ev.pointerId)
  } catch {
    /* already released */
  }
  captureEl = null
  emit('resizeEnd', size)
}

function onPointerDown(ev: PointerEvent) {
  if (ev.button !== 0) return
  ev.preventDefault()
  ev.stopPropagation()
  resizing.value = true
  activePointerId = ev.pointerId
  // 只在按下时锁定起点尺寸，拖拽中不读会变的 props，避免横向跟丢
  startX = ev.clientX
  startY = ev.clientY
  startW = props.width
  startH = props.height
  pending = null
  captureEl = ev.currentTarget as HTMLElement
  try {
    captureEl.setPointerCapture(ev.pointerId)
  } catch {
    /* ignore */
  }
  document.body.classList.add(FF_RESIZING_CLASS)
  document.body.style.cursor = 'nwse-resize'
  document.body.style.userSelect = 'none'
  document.addEventListener('pointermove', onPointerMove, true)
  document.addEventListener('pointerup', onPointerUp, true)
  document.addEventListener('pointercancel', onPointerUp, true)
}

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  const was = resizing.value
  resizing.value = false
  cleanupListeners(was)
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
    @mousedown.stop.prevent
    @click.stop
    @dblclick.stop
  />
</template>

<style scoped>
.ff-node-resize {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: 6px;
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
  z-index: 40;
  opacity: 0;
  transition: opacity 0.15s;
  touch-action: none;
}
/* 扩大可点热区，避免和右侧连线锚点抢事件时点不中 */
.ff-node-resize::before {
  content: '';
  position: absolute;
  inset: -10px;
}
.ff-node-resize.active {
  opacity: 1;
}
</style>
