<script setup lang="ts">
/**
 * BaseNode 壳（CanvasNodeShell）
 *
 * 插槽约定（新增节点请遵守，勿绕开端口/缩放）:
 * - #header       顶栏：类型标签、状态、删除等
 * - #body / 默认槽  主体内容（预览、编辑区）
 * - #extra-handles  额外端口（如 video firstFrame）；左右默认 ref/out 已内置
 * - 缩放           由壳层 NodeResizeHandle 提供，不走插槽
 *
 * 编辑栏 / 操作栏不在壳内：走 registry.editPanel / topConsole（节点或 Board 挂载）。
 */
import { computed, inject, nextTick, ref, watch, type HTMLAttributes, type StyleValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { Handle, Position } from '@vue-flow/core'
import AddPortMenu from '@/components/canvas/AddPortMenu.vue'
import NodeResizeHandle from '@/components/canvas/NodeResizeHandle.vue'
import {
  getPortActions,
  getPortMenuTitleKey,
  getPortMenu,
  type CanvasPortSide,
} from '@/canvas/registry'
import type { CanvasNodeData, CanvasNodeKind } from '@/types/canvas'

const props = withDefaults(
  defineProps<{
    id: string
    kind: CanvasNodeKind
    /** 动态端口菜单使用的节点 payload */
    nodeData?: CanvasNodeData
    selected?: boolean
    width: number
    height: number
    minWidth?: number
    minHeight?: number
    resizable?: boolean
    /** 点击壳层是否选中；文本等自管选中时可关 */
    autoSelect?: boolean
    rootClass?: HTMLAttributes['class']
    rootStyle?: StyleValue
  }>(),
  {
    selected: false,
    minWidth: 180,
    minHeight: 140,
    resizable: true,
    autoSelect: true,
  },
)

type CanvasBridge = {
  onSelect: (nodeId: string) => void
  onUpdateData: (nodeId: string, patch: Partial<CanvasNodeData>, persist?: boolean) => void
  addPortNode?: (
    nodeId: string,
    side: CanvasPortSide,
    kind: CanvasNodeKind,
    at?: { x: number; y: number },
  ) => void
  onPortDragStart?: (
    nodeId: string,
    side: CanvasPortSide,
    clientX: number,
    clientY: number,
  ) => void
  onPortDragEnd?: (
    nodeId: string,
    side: CanvasPortSide,
    clientX: number,
    clientY: number,
    dragged: boolean,
  ) => void
  onPortAction?: (
    nodeId: string,
    side: CanvasPortSide,
    actionId: string,
  ) => void | Promise<void>
}

const bridge = inject<CanvasBridge | null>('ffCanvas', null)
const { t } = useI18n()

const refMenu = computed(() => getPortMenu(props.kind, 'ref', props.nodeData))
const outMenu = computed(() => getPortMenu(props.kind, 'out', props.nodeData))
const refActions = computed(() => getPortActions(props.kind, 'ref'))
const outActions = computed(() => getPortActions(props.kind, 'out', props.nodeData))
const outMenuTitleKey = computed(() => getPortMenuTitleKey(props.kind, 'out'))
const showRefPlus = computed(
  () => refMenu.value.length > 0 || refActions.value.length > 0,
)
const showOutPlus = computed(
  () => outMenu.value.length > 0 || outActions.value.length > 0,
)

const leftMenuOpen = ref(false)
const rightMenuOpen = ref(false)
const leftPlusRef = ref<{ $el?: HTMLElement } | HTMLElement | null>(null)
const rightPlusRef = ref<{ $el?: HTMLElement } | HTMLElement | null>(null)
/** 拖拽缩放时用本地尺寸，避免每帧写回文档打断 pointer capture */
const liveSize = ref<{ width: number; height: number } | null>(null)

const displayWidth = computed(() => liveSize.value?.width ?? props.width)
const displayHeight = computed(() => liveSize.value?.height ?? props.height)

const mergedRootStyle = computed(() => {
  const base: Record<string, string> = {}
  if (props.rootStyle && typeof props.rootStyle === 'object' && !Array.isArray(props.rootStyle)) {
    for (const [k, v] of Object.entries(props.rootStyle as Record<string, unknown>)) {
      // 宽高由壳层 live/props 独占，避免和 rootStyle 里旧尺寸打架
      if (k === 'width' || k === 'height') continue
      if (v != null && v !== false) base[k] = String(v)
    }
  }
  return {
    ...base,
    width: `${displayWidth.value}px`,
    height: `${displayHeight.value}px`,
  }
})

const leftAnchorEl = computed(() => {
  const r = leftPlusRef.value
  if (!r) return null
  return (r as { $el?: HTMLElement }).$el ?? (r as HTMLElement)
})
const rightAnchorEl = computed(() => {
  const r = rightPlusRef.value
  if (!r) return null
  return (r as { $el?: HTMLElement }).$el ?? (r as HTMLElement)
})

let plusMoved = false
let plusDown: { x: number; y: number; side: CanvasPortSide } | null = null

function resolveEl(target: EventTarget | null): HTMLElement | null {
  return (target as HTMLElement | null) ?? null
}

function onPlusPointerDown(side: CanvasPortSide, ev: PointerEvent) {
  plusMoved = false
  plusDown = { x: ev.clientX, y: ev.clientY, side }
  bridge?.onPortDragStart?.(props.id, side, ev.clientX, ev.clientY)

  const onMove = (e: PointerEvent) => {
    if (!plusDown) return
    if (Math.hypot(e.clientX - plusDown.x, e.clientY - plusDown.y) > 8) {
      plusMoved = true
      if (side === 'ref') leftMenuOpen.value = false
      else rightMenuOpen.value = false
    }
  }
  const onUp = (e: PointerEvent) => {
    window.removeEventListener('pointermove', onMove, true)
    window.removeEventListener('pointerup', onUp, true)
    window.removeEventListener('pointercancel', onUp, true)
    const start = plusDown
    const dragged =
      plusMoved ||
      (!!start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8)
    plusMoved = dragged
    plusDown = null
    bridge?.onPortDragEnd?.(props.id, side, e.clientX, e.clientY, dragged)
  }
  window.addEventListener('pointermove', onMove, true)
  window.addEventListener('pointerup', onUp, true)
  window.addEventListener('pointercancel', onUp, true)
}

function onPlusClick(side: CanvasPortSide, ev: MouseEvent) {
  ev.preventDefault()
  ev.stopPropagation()
  if (plusMoved) {
    plusMoved = false
    return
  }
  if (side === 'ref') {
    rightMenuOpen.value = false
    leftMenuOpen.value = !leftMenuOpen.value
  } else {
    leftMenuOpen.value = false
    rightMenuOpen.value = !rightMenuOpen.value
  }
}

function onPick(side: CanvasPortSide, kind: CanvasNodeKind) {
  bridge?.addPortNode?.(props.id, side, kind)
  leftMenuOpen.value = false
  rightMenuOpen.value = false
}

function onAction(side: CanvasPortSide, id: string) {
  void bridge?.onPortAction?.(props.id, side, id)
  leftMenuOpen.value = false
  rightMenuOpen.value = false
}

function onResize(size: { width: number; height: number }) {
  liveSize.value = size
}

function onResizeEnd(size: { width: number; height: number }) {
  liveSize.value = size
  bridge?.onUpdateData(props.id, size, true)
}

watch(
  () => [props.width, props.height] as const,
  ([w, h]) => {
    // 文档尺寸追上 live 后清本地态；缩放中 props 未变则不动
    if (!liveSize.value) return
    if (liveSize.value.width === w && liveSize.value.height === h) {
      liveSize.value = null
    }
  },
)

const editingNote = ref(false)
const draftNote = ref('')
const noteInputRef = ref<HTMLInputElement | null>(null)
const savedNote = computed(() => props.nodeData?.note?.trim() ?? '')
const nodeName = computed(() => {
  const title = props.nodeData?.title?.trim()
  if (title) return title
  const key = `canvas.kind.${props.kind}`
  const translated = t(key)
  return translated === key ? props.kind : translated
})
const noteLabel = computed(() => savedNote.value || nodeName.value)

function startEditNote(ev: MouseEvent) {
  ev.preventDefault()
  ev.stopPropagation()
  if (editingNote.value) return
  draftNote.value = savedNote.value || nodeName.value
  editingNote.value = true
  bridge?.onSelect(props.id)
  void nextTick(() => {
    const el = noteInputRef.value
    if (!el) return
    el.focus()
    el.select()
  })
}

function commitNote() {
  if (!editingNote.value) return
  const next = draftNote.value.trim()
  editingNote.value = false
  const note = next && next !== nodeName.value ? next : ''
  if (note === savedNote.value) return
  bridge?.onUpdateData(props.id, { note }, true)
}

function cancelNote() {
  editingNote.value = false
  draftNote.value = props.nodeData?.note ?? ''
}

function onNoteKeydown(ev: KeyboardEvent) {
  if (ev.isComposing || ev.keyCode === 229) return
  if (ev.key === 'Enter') {
    ev.preventDefault()
    ev.stopPropagation()
    commitNote()
    return
  }
  if (ev.key === 'Escape') {
    ev.preventDefault()
    ev.stopPropagation()
    cancelNote()
  }
}

function onRootPointerDown(ev: PointerEvent) {
  if (!props.autoSelect) return
  if (ev.button !== 0) return
  const el = resolveEl(ev.target)
  if (el?.closest?.('.ff-handle-plus-anchor')) return
  if (el?.closest?.('.ff-node-resize')) return
  if (el?.closest?.('.ff-node-note')) return
  bridge?.onSelect(props.id)
}

function onRootClick(ev: MouseEvent) {
  if (!props.autoSelect) return
  const el = resolveEl(ev.target)
  if (el?.closest?.('.ff-handle-plus-anchor')) return
  if (el?.closest?.('.ff-node-note')) return
  bridge?.onSelect(props.id)
}
</script>

<template>
  <div
    class="ff-node-shell"
    :class="[rootClass, { selected: props.selected, resizing: !!liveSize }]"
    :style="mergedRootStyle"
    @pointerdown="onRootPointerDown"
    @click.stop="onRootClick"
  >
    <Handle
      id="ref"
      class="ff-handle ff-handle-anchor"
      type="target"
      :position="Position.Left"
      :title="t('canvas.params.handleHint')"
    />

    <Handle
      v-if="showRefPlus"
      id="context"
      ref="leftPlusRef"
      class="ff-handle ff-handle-plus-anchor nodrag nopan"
      type="source"
      :position="Position.Left"
      :title="t('canvas.params.addContext')"
      @pointerdown="onPlusPointerDown('ref', $event)"
      @click.stop="onPlusClick('ref', $event)"
    >
      <span class="ff-handle-plus-face" aria-hidden="true">+</span>
    </Handle>

    <slot name="extra-handles" />

    <slot name="header" />

    <slot name="body">
      <slot />
    </slot>

    <div
      class="ff-node-note nodrag nopan nowheel"
      :class="{ editing: editingNote }"
      @pointerdown.stop
      @mousedown.stop
      @click.stop
      @dblclick.stop.prevent="startEditNote"
    >
      <input
        v-if="editingNote"
        ref="noteInputRef"
        v-model="draftNote"
        class="ff-node-note-input"
        type="text"
        maxlength="80"
        :placeholder="nodeName"
        :aria-label="t('canvas.nodeNote')"
        @keydown="onNoteKeydown"
        @blur="commitNote"
      />
      <span v-else class="ff-node-note-text">{{ noteLabel }}</span>
    </div>

    <Handle
      id="out"
      ref="rightPlusRef"
      class="ff-handle ff-handle-anchor"
      :class="{ 'ff-handle-plus-anchor': showOutPlus, nodrag: showOutPlus, nopan: showOutPlus }"
      type="source"
      :position="Position.Right"
      :title="showOutPlus ? t('canvas.params.addDownstream') : undefined"
      @pointerdown="showOutPlus ? onPlusPointerDown('out', $event) : undefined"
      @click.stop="showOutPlus ? onPlusClick('out', $event) : undefined"
    >
      <span v-if="showOutPlus" class="ff-handle-plus-face is-right" aria-hidden="true">+</span>
    </Handle>

    <NodeResizeHandle
      v-if="resizable"
      :width="liveSize?.width ?? width"
      :height="liveSize?.height ?? height"
      :min-width="minWidth"
      :min-height="minHeight"
      @resize="onResize"
      @resize-end="onResizeEnd"
    />

    <AddPortMenu
      :open="leftMenuOpen"
      side="ref"
      :kinds="refMenu"
      :actions="refActions"
      :anchor-el="leftAnchorEl"
      @pick="onPick('ref', $event)"
      @action="onAction('ref', $event)"
      @close="leftMenuOpen = false"
    />
    <AddPortMenu
      :open="rightMenuOpen"
      side="out"
      :kinds="outMenu"
      :actions="outActions"
      :title-key="outMenuTitleKey"
      :anchor-el="rightAnchorEl"
      @pick="onPick('out', $event)"
      @action="onAction('out', $event)"
      @close="rightMenuOpen = false"
    />
  </div>
</template>

<style scoped>
.ff-node-shell {
  position: relative;
}
.ff-node-note {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  min-height: 22px;
  margin: 0 12px 10px;
  max-width: calc(100% - 40px);
  pointer-events: auto;
}
.ff-node-note-text {
  display: block;
  max-width: 100%;
  font-size: 0.9em;
  font-weight: 500;
  line-height: 1.3;
  color: #52525b;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: text;
  user-select: none;
}
.ff-node-note-input {
  width: 100%;
  min-width: 0;
  margin: 0;
  padding: 1px 0;
  border: none;
  border-bottom: 1px solid color-mix(in srgb, var(--primary) 55%, transparent);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.9em;
  font-weight: 500;
  line-height: 1.3;
  outline: none;
}
.ff-node-shell.is-fullscreen .ff-node-note {
  display: none;
}
:root[data-theme='dark'] .ff-node-note-text {
  color: #a1a1aa;
}
.ff-node-shell.resizing {
  /* 缩放中禁止子项抢事件 */
  user-select: none;
}
.ff-node-shell:hover :deep(.ff-node-resize),
.ff-node-shell.selected :deep(.ff-node-resize),
.ff-node-shell.resizing :deep(.ff-node-resize) {
  opacity: 1;
}
.ff-handle {
  width: 1px !important;
  height: 1px !important;
  min-width: 1px !important;
  min-height: 1px !important;
  background: transparent !important;
  border: none !important;
}
</style>
