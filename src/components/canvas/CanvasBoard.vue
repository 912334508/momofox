<script setup lang="ts">
import { computed, onMounted, onUnmounted, provide, ref, markRaw } from 'vue'
import {
  VueFlow,
  useVueFlow,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type NodeMouseEvent,
  type NodeDragEvent,
  type OnConnectStartParams,
} from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { MiniMap } from '@vue-flow/minimap'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/minimap/dist/style.css'

import AddNodePanel from '@/components/canvas/AddNodePanel.vue'
import AddContextMenu from '@/components/canvas/AddContextMenu.vue'
import CanvasEmptyQuickAdd from '@/components/canvas/CanvasEmptyQuickAdd.vue'
import NodeGenBar from '@/components/canvas/NodeGenBar.vue'
import DisconnectEdge from '@/components/canvas/DisconnectEdge.vue'
import { getCanvasNodeTypes } from '@/canvas/registry'
import { canGenerateKind } from '@/canvas/registry'
import { useCanvasDocument } from '@/composables/useCanvasDocument'
import type {
  CanvasFlowNode,
  CanvasIncomingRef,
  CanvasNodeData,
  CanvasNodeKind,
} from '@/types/canvas'
import { isTextParamSourceKind } from '@/types/canvas'

const FLOW_ID = 'filmflow-canvas'
const MIN_ZOOM = 0.2
const MAX_ZOOM = 2
/** 双指滑动平移灵敏度 */
const PAN_SPEED = 1.25
/** 触控板 pinch（pixel delta）缩放灵敏度 — 越大越灵敏 */
const PINCH_ZOOM_SENS = 0.016
/** 按住 Ctrl/⌘ + 鼠标滚轮 缩放灵敏度 */
const KEY_ZOOM_SENS = 0.0032
/** 拉线吸附半径：靠近模块即可连，不必精确对准圆点 */
const CONNECTION_RADIUS = 88
const connectionLineStyle = {
  stroke: 'var(--nav-active-solid)',
  strokeWidth: 2,
} as const

const canvas = useCanvasDocument()
const { onNodeDragStop, viewport, setViewport } = useVueFlow(FLOW_ID)
const boardRef = ref<HTMLElement | null>(null)

/** 注册表一次构建，避免每次渲染重建 nodeTypes */
const nodeTypes = getCanvasNodeTypes()
const edgeTypes = { disconnect: markRaw(DisconnectEdge) }

const isEmpty = computed(() => canvas.nodes.value.length === 0)
const showGenBar = computed(() => {
  const node = canvas.selectedNode.value
  return !!node && canGenerateKind(node.type)
})

/** 拉线到空白：弹出添加上下文菜单 */
const dropContextMenu = ref<{
  targetId: string
  clientX: number
  clientY: number
  flowX: number
  flowY: number
} | null>(null)

let connectStart: OnConnectStartParams | null = null
let connectSucceeded = false

/** rAF 合并触控板高频 wheel，避免每事件触发一次 setViewport */
type WheelBatch = {
  deltaX: number
  deltaY: number
  deltaMode: number
  clientX: number
  clientY: number
  zoomGesture: boolean
}
let wheelRaf = 0
let wheelBatch: WheelBatch | null = null

function isEditableTarget(el: EventTarget | null) {
  if (!(el instanceof Element)) return false
  return !!el.closest(
    'input, textarea, select, [contenteditable="true"], .ProseMirror, .ff-text-tiptap',
  )
}

function shouldIgnoreWheel(target: EventTarget | null) {
  if (!(target instanceof Element)) return true

  // 仅拦截「正在输入」的浮层；悬停未聚焦时仍可平移画布
  const chrome = target.closest(
    '.ff-gen-bar, .ff-add-panel, .ff-text-fs-mask, .ff-bottom, .ff-add-context, .vue-flow__minimap',
  )
  if (chrome) {
    const active = document.activeElement
    if (active instanceof Node && chrome.contains(active) && isEditableTarget(active)) {
      return true
    }
    // 小地图自身滚轮缩放保留
    if (chrome.classList.contains('vue-flow__minimap')) return true
    if (chrome.classList.contains('ff-add-context')) return true
    return false
  }

  // 节点内输入区：未聚焦不拦截
  const editable = target.closest(
    'input, textarea, select, [contenteditable="true"], .ProseMirror, .ff-text-tiptap, .nowheel',
  )
  if (!editable) return false
  const active = document.activeElement
  return !!(active instanceof Node && editable.contains(active))
}

function onBoardWheel(ev: WheelEvent) {
  if (shouldIgnoreWheel(ev.target)) return
  if (!(ev.target instanceof Element) || !ev.target.closest('.vue-flow')) return

  ev.preventDefault()

  const zoomGesture = ev.ctrlKey || ev.metaKey
  if (wheelBatch && wheelBatch.zoomGesture === zoomGesture) {
    wheelBatch.deltaX += ev.deltaX
    wheelBatch.deltaY += ev.deltaY
    wheelBatch.clientX = ev.clientX
    wheelBatch.clientY = ev.clientY
    wheelBatch.deltaMode = ev.deltaMode
  } else {
    wheelBatch = {
      deltaX: ev.deltaX,
      deltaY: ev.deltaY,
      deltaMode: ev.deltaMode,
      clientX: ev.clientX,
      clientY: ev.clientY,
      zoomGesture,
    }
  }

  if (!wheelRaf) {
    wheelRaf = requestAnimationFrame(flushWheel)
  }
}

function flushWheel() {
  wheelRaf = 0
  const batch = wheelBatch
  wheelBatch = null
  if (!batch) return

  const vp = viewport.value
  if (!vp) return
  const board = boardRef.value
  if (!board) return

  if (batch.zoomGesture) {
    // deltaMode: 0=pixel(触控板) 1=line(鼠标) 2=page
    const unit = batch.deltaMode === 1 ? 16 : batch.deltaMode === 2 ? 120 : 1
    const dy = batch.deltaY * unit
    const sens = batch.deltaMode === 0 ? PINCH_ZOOM_SENS : KEY_ZOOM_SENS * 10
    const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, vp.zoom * Math.exp(-dy * sens)))
    if (Math.abs(nextZoom - vp.zoom) < 1e-4) return

    const rect = board.getBoundingClientRect()
    const mx = batch.clientX - rect.left
    const my = batch.clientY - rect.top
    const fx = (mx - vp.x) / vp.zoom
    const fy = (my - vp.y) / vp.zoom
    setViewport({
      x: mx - fx * nextZoom,
      y: my - fy * nextZoom,
      zoom: nextZoom,
    })
    return
  }

  const norm = batch.deltaMode === 1 ? 20 : batch.deltaMode === 2 ? 40 : 1
  setViewport({
    x: vp.x - batch.deltaX * norm * PAN_SPEED,
    y: vp.y - batch.deltaY * norm * PAN_SPEED,
    zoom: vp.zoom,
  })
}

function deleteNode(nodeId: string) {
  canvas.removeNode(nodeId)
  void canvas.persist()
}

provide('ffCanvas', {
  selectedNodeId: canvas.selectedNodeId,
  edges: canvas.edges,
  onExpand(nodeId: string, side: 'left' | 'right') {
    const node = canvas.addNodeBeside(nodeId, side)
    if (node) {
      // 延后一拍，避免同次点击冒泡到画布清掉选中
      queueMicrotask(() => canvas.selectNode(node.id))
    }
    void canvas.persist()
  },
  onSelect(nodeId: string) {
    canvas.selectNode(nodeId)
  },
  onDelete(nodeId: string) {
    deleteNode(nodeId)
  },
  onUpdateData(nodeId: string, patch: Partial<CanvasNodeData>, persist = false) {
    canvas.updateNodeData(nodeId, patch)
    if (persist) void canvas.persist()
  },
  getIncomingRefs(nodeId: string): CanvasIncomingRef[] {
    return canvas.getIncomingRefs(nodeId)
  },
  addParamUpstream(nodeId: string, kind: 'text' | 'image', at?: { x: number; y: number }) {
    const node = canvas.addParamUpstream(nodeId, kind, at)
    if (node) {
      queueMicrotask(() => canvas.selectNode(node.id))
    }
    void canvas.persist()
  },
  removeIncomingRef(edgeId: string) {
    canvas.removeEdge(edgeId)
    void canvas.persist()
  },
})

/** 仅映射业务字段，不写入 selected，避免与 Vue Flow 选中态互刷死循环 */
const flowNodes = computed(() =>
  canvas.nodes.value.map((n) => ({
    id: n.id,
    type: n.type,
    position: { ...n.position },
    data: n.data,
    // 文本节点编辑区占满卡片，仅允许从标题条拖动
    ...(n.type === 'text' ? { dragHandle: '.ff-text-drag' } : {}),
  })),
)

const flowEdges = computed(() =>
  canvas.edges.value.map((e) => ({
    id: e.id,
    type: 'disconnect',
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? 'out',
    targetHandle: e.targetHandle ?? 'ref',
    style: { stroke: 'transparent' },
  })),
)

function onNodeClick(ev: NodeMouseEvent) {
  canvas.selectNode(String(ev.node.id))
  // 点选模块本身不自动聚焦输入框；只有点到可编辑区才保持焦点
  blurActiveEditableUnless(ev.event?.target ?? null)
}

function onPaneClick() {
  canvas.selectNode(null)
  dropContextMenu.value = null
  blurActiveEditableUnless(null)
}

/** 右键拖动画布时禁用浏览器菜单 */
function onPaneContextMenu(ev: MouseEvent) {
  ev.preventDefault()
}

function eventClientPos(event: MouseEvent | TouchEvent) {
  if ('changedTouches' in event && event.changedTouches[0]) {
    return { x: event.changedTouches[0].clientX, y: event.changedTouches[0].clientY }
  }
  if ('clientX' in event) return { x: event.clientX, y: event.clientY }
  return { x: 0, y: 0 }
}

/** 统一连线方向：仅「从文本左侧 + 拉出」时反转为 上游 → 文本；其余保持拖拽方向 */
function normalizeConnection(connection: Connection): Connection | null {
  if (!connection.source || !connection.target) return null
  let source = connection.source
  let target = connection.target
  let sourceHandle = connection.sourceHandle ?? 'out'
  let targetHandle = connection.targetHandle ?? 'ref'

  const sourceNode = canvas.nodes.value.find((n) => n.id === source)
  const targetNode = canvas.nodes.value.find((n) => n.id === target)
  if (!sourceNode || !targetNode) return null
  if (source === target) return null

  // 从文本左侧 context 拉到其它模块：语义是加上游参数 → 反转为 其它 → 文本
  if (sourceHandle === 'context') {
    source = connection.target
    target = connection.source
    sourceHandle = 'out'
    targetHandle = 'ref'
  } else {
    // 正常：右侧 out → 左侧 ref，不要对 text→text 做反转
    if (sourceHandle === 'context') sourceHandle = 'out'
    if (!targetHandle || targetHandle === 'context' || targetHandle === 'out') {
      // 若误拖到对方的 out，仍落到默认入边 ref
      targetHandle = 'ref'
    }
    if (!sourceHandle || sourceHandle === 'ref') sourceHandle = 'out'
  }

  const next: Connection = { source, target, sourceHandle, targetHandle }
  if (!isValidConnection(next)) return null
  return next
}

function commitConnection(connection: Connection) {
  const normalized = normalizeConnection(connection)
  if (!normalized) return false
  canvas.onConnect({
    source: normalized.source,
    target: normalized.target,
    sourceHandle: normalized.sourceHandle,
    targetHandle: normalized.targetHandle,
  })
  void canvas.persist()
  return true
}

function onConnectStart(params: OnConnectStartParams | (OnConnectStartParams & { event?: MouseEvent })) {
  connectStart = {
    nodeId: params.nodeId,
    handleId: params.handleId ?? null,
    handleType: params.handleType,
  }
  connectSucceeded = false
  dropContextMenu.value = null
}

function onConnect(connection: Connection) {
  if (commitConnection(connection)) connectSucceeded = true
}

function isValidConnection(connection: Connection | null) {
  if (!connection?.source || !connection.target) return false
  const source = canvas.nodes.value.find((n) => n.id === connection.source)
  const target = canvas.nodes.value.find((n) => n.id === connection.target)
  if (!source || !target) return false
  if (source.id === target.id) return false
  if (target.type === 'text') return isTextParamSourceKind(source.type)
  return true
}

/** 松手时：若未连上 handle，但落在模块上 → 直接连；落空白且从文本左侧出发 → 弹参数菜单 */
function onConnectEnd(event?: MouseEvent | TouchEvent) {
  const start = connectStart
  connectStart = null
  if (connectSucceeded || !start?.nodeId || !event) return

  const { x: clientX, y: clientY } = eventClientPos(event)
  const under = document.elementFromPoint(clientX, clientY)
  const nodeEl = under?.closest?.('.vue-flow__node') as HTMLElement | null
  const dropNodeId = nodeEl?.getAttribute('data-id') || null

  if (dropNodeId && dropNodeId !== start.nodeId) {
    const startedAsSource =
      start.handleType === 'source' ||
      start.handleId === 'out' ||
      start.handleId === 'context'
    const draft: Connection = startedAsSource
      ? {
          source: start.nodeId,
          target: dropNodeId,
          sourceHandle: start.handleId === 'context' ? 'context' : start.handleId ?? 'out',
          targetHandle: 'ref',
        }
      : {
          source: dropNodeId,
          target: start.nodeId,
          sourceHandle: 'out',
          targetHandle: start.handleId ?? 'ref',
        }
    if (commitConnection(draft)) return
  }

  // 空白处：文本左侧拉线 = 点击加号
  const startNode = canvas.nodes.value.find((n) => n.id === start.nodeId)
  const fromTextLeft =
    startNode?.type === 'text' &&
    (start.handleId === 'context' ||
      start.handleId === 'ref' ||
      start.handleType === 'target')
  if (!dropNodeId && fromTextLeft) {
    const vp = viewport.value
    const flowX = (clientX - (vp?.x ?? 0)) / (vp?.zoom || 1)
    const flowY = (clientY - (vp?.y ?? 0)) / (vp?.zoom || 1)
    // 不选中模块，避免弹出上下编辑栏
    dropContextMenu.value = {
      targetId: start.nodeId,
      clientX,
      clientY,
      flowX,
      flowY,
    }
  }
}

function onDropContextPick(kind: 'text' | 'image') {
  const drop = dropContextMenu.value
  dropContextMenu.value = null
  if (!drop) return
  const node = canvas.addParamUpstream(drop.targetId, kind, { x: drop.flowX, y: drop.flowY })
  if (node) {
    queueMicrotask(() => canvas.selectNode(node.id))
  }
  void canvas.persist()
}

const selectedIncomingRefs = computed(() => {
  const id = canvas.selectedNodeId.value
  if (!id) return [] as CanvasIncomingRef[]
  return canvas.getIncomingRefs(id)
})

function onRemoveParam(edgeId: string) {
  canvas.removeEdge(edgeId)
  void canvas.persist()
}

function onNodesChange(changes: NodeChange[]) {
  const removed = changes.filter((c) => c.type === 'remove')
  if (!removed.length) return
  for (const c of removed) {
    if (c.type === 'remove') canvas.removeNode(c.id)
  }
  void canvas.persist()
}

function onEdgesChange(changes: EdgeChange[]) {
  const removed = changes.filter((c) => c.type === 'remove')
  if (!removed.length) return
  for (const c of removed) {
    if (c.type === 'remove') canvas.removeEdge(c.id)
  }
  void canvas.persist()
}

onNodeDragStop((payload: NodeDragEvent) => {
  const { node } = payload
  canvas.nodes.value = canvas.nodes.value.map((n) =>
    n.id === node.id
      ? { ...n, position: { x: node.position.x, y: node.position.y } }
      : n,
  ) as CanvasFlowNode[]
  void canvas.persist()
})

function onAdd(kind: CanvasNodeKind) {
  canvas.addNode(kind)
  void canvas.persist()
}

async function onGenerate() {
  await canvas.generateSelected()
  await canvas.persist()
}

function onUpdatePrompt(value: string) {
  const id = canvas.selectedNodeId.value
  if (!id) return
  canvas.updateNodeData(id, { prompt: value })
}

function onUpdateModel(value: string) {
  const id = canvas.selectedNodeId.value
  if (!id) return
  canvas.updateNodeData(id, { model: value })
}

function onUpdateBody(value: string) {
  const id = canvas.selectedNodeId.value
  if (!id) return
  canvas.updateNodeData(id, { bodyText: value })
}

/** 非点击输入区时收起焦点，避免选中模块后键盘被输入框抢走 */
function blurActiveEditableUnless(target: EventTarget | null) {
  if (isEditableTarget(target)) return
  const active = document.activeElement
  if (!(active instanceof HTMLElement)) return
  if (!isEditableTarget(active)) return
  active.blur()
}

function onKeyDown(ev: KeyboardEvent) {
  if (ev.key !== 'Delete' && ev.key !== 'Backspace') return
  if (isEditableTarget(ev.target)) return
  const id = canvas.selectedNodeId.value
  if (!id) return
  ev.preventDefault()
  deleteNode(id)
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  // capture + non-passive：拦截触控板 pinch（ctrl+wheel），并避免浏览器页级缩放
  boardRef.value?.addEventListener('wheel', onBoardWheel, { passive: false, capture: true })
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  boardRef.value?.removeEventListener('wheel', onBoardWheel, true)
  if (wheelRaf) {
    cancelAnimationFrame(wheelRaf)
    wheelRaf = 0
  }
  wheelBatch = null
})
</script>

<template>
  <div ref="boardRef" class="ff-canvas-board">
    <AddNodePanel
      :open="canvas.addPanelOpen.value"
      @close="canvas.addPanelOpen.value = false"
      @add="onAdd"
    />

    <VueFlow
      :id="FLOW_ID"
      :nodes="flowNodes"
      :edges="flowEdges"
      :node-types="nodeTypes"
      :edge-types="edgeTypes"
      :min-zoom="MIN_ZOOM"
      :max-zoom="MAX_ZOOM"
      :default-viewport="{ x: 0, y: 0, zoom: 1 }"
      :delete-key-code="null"
      :is-valid-connection="isValidConnection"
      :connection-radius="CONNECTION_RADIUS"
      :connection-line-style="connectionLineStyle"
      :pan-on-scroll="false"
      :zoom-on-scroll="false"
      :zoom-on-pinch="false"
      :pan-on-drag="[2]"
      :zoom-on-double-click="false"
      elevate-nodes-on-select
      class="ff-flow"
      @node-click="onNodeClick"
      @pane-click="onPaneClick"
      @pane-context-menu="onPaneContextMenu"
      @connect-start="onConnectStart"
      @connect="onConnect"
      @connect-end="onConnectEnd"
      @nodes-change="onNodesChange"
      @edges-change="onEdgesChange"
    >
      <Background :gap="22" :size="1.2" color="rgba(120,130,150,0.45)" />
      <MiniMap v-if="!isEmpty" pannable zoomable position="bottom-right" />
    </VueFlow>

    <CanvasEmptyQuickAdd v-if="isEmpty" @add="onAdd" />

    <AddContextMenu
      :open="!!dropContextMenu"
      :anchor-point="
        dropContextMenu
          ? { x: dropContextMenu.clientX, y: dropContextMenu.clientY }
          : null
      "
      @pick="onDropContextPick"
      @close="dropContextMenu = null"
    />

    <NodeGenBar
      v-if="showGenBar"
      :node="canvas.selectedNode.value"
      :incoming-refs="selectedIncomingRefs"
      @update-prompt="onUpdatePrompt"
      @update-model="onUpdateModel"
      @update-body="onUpdateBody"
      @generate="onGenerate"
      @remove-param="onRemoveParam"
    />
  </div>
</template>

<style scoped>
.ff-canvas-board {
  position: absolute;
  inset: 0;
  background: var(--bg, #f3f4f6);
  --ff-theme: var(--nav-active-solid);
}
.ff-flow {
  width: 100%;
  height: 100%;
}
:deep(.vue-flow__pane) {
  cursor: default;
}
:deep(.vue-flow__pane.dragging) {
  cursor: grabbing;
}
:deep(.vue-flow__minimap) {
  background: color-mix(in srgb, var(--sidebar-bg) 90%, transparent) !important;
  margin-bottom: 64px;
  margin-right: 8px;
}
:deep(.vue-flow__node) {
  font-size: 13px;
}
:deep(.vue-flow__connection-path) {
  stroke: var(--ff-theme, var(--nav-active-solid)) !important;
}

/* 连接锚点：1px 贴边居中（连线无间隙）；热区放大；加号单独显示 */
:deep(.vue-flow__handle.ff-handle) {
  width: 1px !important;
  height: 1px !important;
  min-width: 1px !important;
  min-height: 1px !important;
  border: none !important;
  background: transparent !important;
  z-index: 5;
}
:deep(.vue-flow__handle.ff-handle-anchor::before),
:deep(.vue-flow__handle.ff-handle-frame::before) {
  content: '';
  position: absolute;
  inset: -22px;
  border-radius: 999px;
  background: transparent;
}
:deep(.vue-flow__handle.ff-handle-plus-anchor) {
  width: 1px !important;
  height: 1px !important;
  min-width: 1px !important;
  min-height: 1px !important;
  border: none !important;
  background: transparent !important;
  overflow: visible !important;
  z-index: 6;
  /* 禁止 Vue Flow 连接中/选中态改色 */
  box-shadow: none !important;
}
:deep(.vue-flow__handle.ff-handle-plus-anchor.connecting),
:deep(.vue-flow__handle.ff-handle-plus-anchor.valid),
:deep(.vue-flow__handle.ff-handle-plus-anchor.invalid) {
  background: transparent !important;
  box-shadow: none !important;
}
:deep(.vue-flow__handle.ff-handle-plus-anchor .ff-handle-plus-face) {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 24px;
  height: 24px;
  transform: translate(-50%, -50%) translateX(-34px);
  border-radius: 50%;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 94%, transparent);
  color: var(--text);
  font-size: 16px;
  font-weight: 500;
  display: grid;
  place-items: center;
  box-shadow: none;
  opacity: 0;
  transition: opacity 0.15s;
  pointer-events: auto;
  cursor: pointer;
}
:deep(.vue-flow__node:hover .ff-handle-plus-face),
:deep(.vue-flow__node.selected .ff-handle-plus-face) {
  opacity: 1;
}
/* 选中/连接中也不变色，与右侧加号一致 */
:deep(.vue-flow__handle.ff-handle-plus-anchor.connecting .ff-handle-plus-face),
:deep(.vue-flow__handle.ff-handle-plus-anchor.valid .ff-handle-plus-face),
:deep(.vue-flow__node.selected .ff-handle-plus-face) {
  border-color: var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 94%, transparent);
  color: var(--text);
  box-shadow: none;
}
:deep(.vue-flow__handle.ff-handle-frame) {
  background: transparent !important;
  border: none !important;
}
</style>
