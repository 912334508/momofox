<script setup lang="ts">
/** 模块编辑栏外壳：定位 + 双向缩放；内容由各 kind 面板提供 */
import { computed, onBeforeUnmount, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNodeFloatAnchor } from '@/canvas/useNodeFloatAnchor'
import {
  EDIT_BAR_MAX_H,
  EDIT_BAR_MAX_W,
  EDIT_BAR_MIN_H,
  EDIT_BAR_MIN_W,
  loadEditBarSize,
  saveEditBarSize,
} from '@/canvas/floatLayout'
import type { CanvasNodeKind } from '@/types/canvas'

const props = defineProps<{
  nodeId: string
  kind: CanvasNodeKind
  enabled: boolean
  /** 额外样式类，如圆角差异 */
  frameClass?: string
  hideWhenMasks?: string[]
}>()

const { t } = useI18n()

const nodeIdRef = toRef(props, 'nodeId')
const enabledRef = toRef(props, 'enabled')
const sizeTick = ref(0)

const { anchor } = useNodeFloatAnchor({
  nodeId: computed(() => (enabledRef.value ? nodeIdRef.value : null)),
  enabled: enabledRef,
  side: 'below',
  hideWhenMasks: props.hideWhenMasks,
  extraDeps: sizeTick,
})

const editWidth = ref(EDIT_BAR_MIN_W)
const editHeight = ref(EDIT_BAR_MIN_H)
const resizingEdit = ref(false)

watch(
  () => props.kind,
  (kind) => {
    const saved = loadEditBarSize(kind)
    editWidth.value = saved.width
    editHeight.value = saved.height
    sizeTick.value += 1
  },
  { immediate: true },
)

let editStartX = 0
let editStartY = 0
let editStartW = 0
let editStartH = 0
let editPointerId: number | null = null
let editCaptureEl: HTMLElement | null = null
let editRaf = 0
let editPending: { width: number; height: number } | null = null

function clampEdit(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

function maxEditWidth() {
  return Math.min(EDIT_BAR_MAX_W, window.innerWidth - 16)
}

function applyEditSize(width: number, height: number) {
  editWidth.value = clampEdit(width, EDIT_BAR_MIN_W, maxEditWidth())
  editHeight.value = clampEdit(height, EDIT_BAR_MIN_H, EDIT_BAR_MAX_H)
}

function flushEditSize() {
  editRaf = 0
  if (!editPending) return
  applyEditSize(editPending.width, editPending.height)
}

function onEditResizeMove(ev: PointerEvent) {
  if (!resizingEdit.value) return
  if (editPointerId != null && ev.pointerId !== editPointerId) return
  ev.preventDefault()
  editPending = {
    width: editStartW + (ev.clientX - editStartX),
    height: editStartH + (ev.clientY - editStartY),
  }
  if (!editRaf) editRaf = requestAnimationFrame(flushEditSize)
}

function onEditResizeUp(ev: PointerEvent) {
  if (!resizingEdit.value) return
  if (editPointerId != null && ev.pointerId !== editPointerId) return
  if (editRaf) {
    cancelAnimationFrame(editRaf)
    editRaf = 0
  }
  if (editPending) applyEditSize(editPending.width, editPending.height)
  editPending = null
  resizingEdit.value = false
  editPointerId = null
  document.removeEventListener('pointermove', onEditResizeMove, true)
  document.removeEventListener('pointerup', onEditResizeUp, true)
  document.removeEventListener('pointercancel', onEditResizeUp, true)
  document.body.style.removeProperty('cursor')
  document.body.style.removeProperty('user-select')
  try {
    editCaptureEl?.releasePointerCapture(ev.pointerId)
  } catch {
    /* ignore */
  }
  editCaptureEl = null
  saveEditBarSize(props.kind, editWidth.value, editHeight.value)
}

function onEditResizeDown(ev: PointerEvent) {
  if (ev.button !== 0) return
  ev.preventDefault()
  ev.stopPropagation()
  resizingEdit.value = true
  editPointerId = ev.pointerId
  editStartX = ev.clientX
  editStartY = ev.clientY
  editStartW = editWidth.value
  editStartH = editHeight.value
  editPending = null
  editCaptureEl = ev.currentTarget as HTMLElement
  try {
    editCaptureEl.setPointerCapture(ev.pointerId)
  } catch {
    /* ignore */
  }
  document.body.style.cursor = 'nwse-resize'
  document.body.style.userSelect = 'none'
  document.addEventListener('pointermove', onEditResizeMove, true)
  document.addEventListener('pointerup', onEditResizeUp, true)
  document.addEventListener('pointercancel', onEditResizeUp, true)
}

onBeforeUnmount(() => {
  document.removeEventListener('pointermove', onEditResizeMove, true)
  document.removeEventListener('pointerup', onEditResizeUp, true)
  document.removeEventListener('pointercancel', onEditResizeUp, true)
  if (editRaf) cancelAnimationFrame(editRaf)
})

defineExpose({ editHeight, editWidth })
</script>

<template>
  <Teleport to="body">
    <div
      v-if="enabled"
      class="ff-edit-bar nodrag nopan nowheel"
      :class="[frameClass, { resizing: resizingEdit, 'is-ready': anchor.visible }]"
      :style="{
        top: `${anchor.top}px`,
        left: `${anchor.left - editWidth / 2}px`,
        width: `${editWidth}px`,
        visibility: anchor.visible ? 'visible' : 'hidden',
        pointerEvents: anchor.visible ? 'auto' : 'none',
      }"
      @wheel.stop
      @mousedown.stop
    >
      <slot :prompt-height="editHeight" />

      <button
        type="button"
        class="ff-edit-resize"
        :title="t('canvas.editBar.resize')"
        :aria-label="t('canvas.editBar.resize')"
        @pointerdown="onEditResizeDown"
        @mousedown.stop.prevent
        @click.stop
      />
    </div>
  </Teleport>
</template>

<style scoped>
.ff-edit-bar {
  position: fixed;
  z-index: 1100;
  box-sizing: border-box;
  min-width: 300px;
  max-width: min(960px, calc(100vw - 16px));
  border-radius: 16px;
  border: 1px solid #e4e4e7;
  background: #ffffff;
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.1);
  padding: 12px 14px 10px;
  pointer-events: auto;
  will-change: top, left, width;
}
:root[data-theme='dark'] .ff-edit-bar {
  border: 1.5px solid #4b5568;
  background: #1e2330;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
}
.ff-edit-bar.resizing {
  user-select: none;
}
.ff-edit-bar.is-image {
  border-radius: 20px;
}
.ff-edit-resize {
  position: absolute;
  right: 2px;
  bottom: 2px;
  width: 16px;
  height: 16px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background:
    linear-gradient(
      135deg,
      transparent 0 46%,
      color-mix(in srgb, var(--text) 40%, transparent) 48% 52%,
      transparent 54% 70%,
      color-mix(in srgb, var(--text) 50%, transparent) 72% 76%,
      transparent 78% 100%
    );
  cursor: nwse-resize;
  z-index: 5;
  opacity: 0.55;
  touch-action: none;
}
.ff-edit-bar:hover .ff-edit-resize,
.ff-edit-bar.resizing .ff-edit-resize {
  opacity: 1;
}
.ff-edit-resize::before {
  content: '';
  position: absolute;
  inset: -8px;
}
</style>
