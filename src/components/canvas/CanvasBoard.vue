<script setup lang="ts">
import { computed, onMounted, onUnmounted, provide, ref, markRaw, watch, nextTick } from 'vue'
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
import AddPortMenu from '@/components/canvas/AddPortMenu.vue'
import CanvasEmptyQuickAdd from '@/components/canvas/CanvasEmptyQuickAdd.vue'
import NodeEditHost from '@/components/canvas/edit/NodeEditHost.vue'
import NodeTopHost from '@/components/canvas/edit/NodeTopHost.vue'
import FloatErrorBoundary from '@/components/canvas/edit/FloatErrorBoundary.vue'
import SelectionActionBar from '@/components/canvas/SelectionActionBar.vue'
import DisconnectEdge from '@/components/canvas/DisconnectEdge.vue'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import {
  canConnectKinds,
  getCanvasNodeTypes,
  getNodeDefinition,
  getPortActions,
  getPortMenu,
  getPortMenuTitleKey,
  type CanvasPortSide,
} from '@/canvas/registry'
import { useCanvasDocument } from '@/composables/useCanvasDocument'
import { useCanvasMinimap } from '@/canvas/useCanvasMinimap'
import {
  defaultSizeFor,
  type CanvasIncomingRef,
  type CanvasNodeData,
  type CanvasNodeKind,
} from '@/types/canvas'

const FLOW_ID = 'filmflow-canvas'
const MIN_ZOOM = 0.2
const MAX_ZOOM = 2
/** 画布默认 / 进入 / 重置缩放 50% */
const DEFAULT_ZOOM = 0.5
const defaultViewport = { x: 0, y: 0, zoom: DEFAULT_ZOOM } as const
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
const { minimapOpen } = useCanvasMinimap()
const { onNodeDragStart, onNodeDragStop, viewport, setViewport, fitView } = useVueFlow(FLOW_ID)
const boardRef = ref<HTMLElement | null>(null)

/** 注册表一次构建，避免每次渲染重建 nodeTypes */
const nodeTypes = getCanvasNodeTypes()
const edgeTypes = { disconnect: markRaw(DisconnectEdge) }

const isEmpty = computed(() => canvas.nodes.value.length === 0)
/** 仅在用户点开定位时显示；节点过多时仍隐藏以免卡顿 */
const showMiniMap = computed(
  () =>
    minimapOpen.value && !isEmpty.value && canvas.nodes.value.length <= 150,
)
/** 选中后再挂浮动栏，避开 Vue Flow 同帧 elevate/update 冲突 */
const floatUiReady = ref(false)
/** 拖动节点时暂时隐藏操作栏 / 编辑栏 */
const nodeDragging = ref(false)
watch(
  () => canvas.selectedNodeIds.value.join('|'),
  async (key) => {
    floatUiReady.value = false
    if (!key) return
    await nextTick()
    requestAnimationFrame(() => {
      floatUiReady.value = true
    })
  },
  { immediate: true },
)

const isMultiSelect = computed(() => canvas.selectedNodeIds.value.length >= 2)

const showTopConsole = computed(() => {
  const node = canvas.selectedNode.value
  if (!node || !floatUiReady.value || nodeDragging.value || isMultiSelect.value) return false
  return !!getNodeDefinition(node.type)?.topConsole
})

const showGenBar = computed(() => {
  const node = canvas.selectedNode.value
  if (!node || !floatUiReady.value || nodeDragging.value || isMultiSelect.value) return false
  return !!getNodeDefinition(node.type)?.editPanel
})

const showSelectionBar = computed(
  () => isMultiSelect.value && floatUiReady.value && !nodeDragging.value,
)

const selectionIds = computed(() => canvas.selectedNodeIds.value)

/** 模板用：避免 plain object 上 Ref 取值不一致 */
const activeNode = computed(() => canvas.selectedNode.value)

/** 拉线到空白：弹出对应端口菜单 */
const dropPortMenu = ref<{
  nodeId: string
  side: CanvasPortSide
  clientX: number
  clientY: number
  flowX: number
  flowY: number
} | null>(null)

const dropPortKinds = computed(() => {
  const drop = dropPortMenu.value
  if (!drop) return [] as CanvasNodeKind[]
  const node = canvas.nodes.value.find((n) => n.id === drop.nodeId)
  if (!node) return []
  return [...getPortMenu(node.type, drop.side, node.data)]
})
const dropPortActions = computed(() => {
  const drop = dropPortMenu.value
  if (!drop) return []
  const node = canvas.nodes.value.find((n) => n.id === drop.nodeId)
  if (!node) return []
  return [...getPortActions(node.type, drop.side, node.data)]
})
const dropPortTitleKey = computed(() => {
  const drop = dropPortMenu.value
  if (!drop) return undefined
  const node = canvas.nodes.value.find((n) => n.id === drop.nodeId)
  if (!node) return undefined
  return getPortMenuTitleKey(node.type, drop.side)
})

let connectStart: OnConnectStartParams | null = null
let connectSucceeded = false
let connectStartClient: { x: number; y: number } | null = null
/** 拖线松手后短暂忽略画布 click，避免刚弹出的菜单被立刻清掉 */
let suppressCanvasClickUntil = 0
const CONNECT_DRAG_THRESHOLD = 20

function shouldSuppressCanvasClick() {
  return Date.now() < suppressCanvasClickUntil
}

/** 屏幕坐标 → 画布 flow 坐标 */
function clientToFlowPos(clientX: number, clientY: number) {
  const vp = viewport.value
  const flowEl =
    (boardRef.value?.querySelector('.vue-flow') as HTMLElement | null) || boardRef.value
  const rect = flowEl?.getBoundingClientRect()
  const left = rect?.left ?? 0
  const top = rect?.top ?? 0
  const zoom = vp?.zoom || 1
  return {
    x: (clientX - left - (vp?.x ?? 0)) / zoom,
    y: (clientY - top - (vp?.y ?? 0)) / zoom,
  }
}

function openDropPortMenu(
  nodeId: string,
  side: CanvasPortSide,
  clientX: number,
  clientY: number,
) {
  const kinds = dropPortKindsFor(nodeId, side)
  const actions = dropPortActionsFor(nodeId, side)
  if (!kinds.length && !actions.length) return
  const flow = clientToFlowPos(clientX, clientY)
  dropPortMenu.value = {
    nodeId,
    side,
    clientX,
    clientY,
    flowX: flow.x,
    flowY: flow.y,
  }
}

function dropPortKindsFor(nodeId: string, side: CanvasPortSide): CanvasNodeKind[] {
  const node = canvas.nodes.value.find((n) => n.id === nodeId)
  if (!node) return []
  return [...getPortMenu(node.type, side, node.data)]
}

function dropPortActionsFor(nodeId: string, side: CanvasPortSide) {
  const node = canvas.nodes.value.find((n) => n.id === nodeId)
  if (!node) return []
  return [...getPortActions(node.type, side, node.data)]
}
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
    '.ff-edit-bar, .ff-add-panel, .ff-text-fs-mask, .ff-image-fs-mask, .ff-crop-mask, .ff-inpaint-mask, .ff-lighting-mask, .ff-lens-mask, .ff-bottom, .ff-add-context, .vue-flow__minimap',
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

async function runPortAction(
  nodeId: string,
  side: CanvasPortSide,
  actionId: string,
  at?: { x: number; y: number },
) {
  if (side !== 'out') return
  const node = canvas.nodes.value.find((item) => item.id === nodeId)
  if (!node) return
  if (node.type === 'script' && actionId === 'scriptAiDecompose') {
    await canvas.runScriptAssetAction(nodeId, 'aiDecompose', at)
    return
  }
  if (node.type === 'script' && actionId === 'scriptAssetGroup') {
    await canvas.runScriptAssetAction(nodeId, 'assetGroup', at)
    return
  }
  if (node.type === 'script' && actionId === 'scriptStoryboard') {
    await canvas.runScriptStoryboard(nodeId, at)
    return
  }
  if (node.type === 'storyboard' && actionId.startsWith('storyboardVideo:')) {
    canvas.runStoryboardShotVideo(nodeId, actionId.slice('storyboardVideo:'.length), at)
  }
}

provide(FF_CANVAS_KEY, {
  selectedNodeId: canvas.selectedNodeId,
  onExpand(nodeId: string, side: 'left' | 'right') {
    const node = canvas.addNodeBeside(nodeId, side)
    if (node) {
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
  async onGenerate() {
    await canvas.generateSelected()
    await canvas.persist({ flush: true })
  },
  getIncomingRefs(nodeId: string): CanvasIncomingRef[] {
    return canvas.getIncomingRefs(nodeId)
  },
  addPortNode(
    nodeId: string,
    side: CanvasPortSide,
    kind: CanvasNodeKind,
    at?: { x: number; y: number },
    dataPatch?: Partial<CanvasNodeData>,
  ) {
    const node =
      side === 'ref'
        ? canvas.addParamUpstream(nodeId, kind, at, dataPatch)
        : canvas.addParamDownstream(nodeId, kind, at, dataPatch)
    if (node) {
      queueMicrotask(() => canvas.selectNode(node.id))
    }
    void canvas.persist()
  },
  onPortDragStart(nodeId: string, side: CanvasPortSide, clientX: number, clientY: number) {
    connectStart = {
      nodeId,
      handleId: side === 'ref' ? 'context' : 'out',
      handleType: 'source',
    }
    connectStartClient = { x: clientX, y: clientY }
    connectSucceeded = false
    dropPortMenu.value = null
  },
  onPortDragEnd(
    nodeId: string,
    side: CanvasPortSide,
    clientX: number,
    clientY: number,
    dragged: boolean,
  ) {
    if (!dragged) return
    suppressCanvasClickUntil = Date.now() + 500
    window.setTimeout(() => {
      if (connectSucceeded) return
      openDropPortMenu(nodeId, side, clientX, clientY)
    }, 50)
  },
  removeIncomingRef(edgeId: string) {
    canvas.removeEdge(edgeId)
    void canvas.persist()
  },
  async onPortAction(nodeId, side, actionId) {
    await runPortAction(nodeId, side, actionId)
  },
} satisfies FfCanvasBridge)

/** 选中态以业务 selectedNodeId 为准；未改动的节点复用同一 flow 对象引用 */
const flowNodeCache = new Map<
  string,
  {
    id: string
    type: CanvasNodeKind
    position: { x: number; y: number }
    data: CanvasNodeData
    selected: boolean
    dragHandle?: string
  }
>()

const flowNodes = computed(() => {
  const selectedSet = new Set(canvas.selectedNodeIds.value)
  const nextIds = new Set<string>()
  const list = canvas.nodes.value.map((n) => {
    nextIds.add(n.id)
    const selected = selectedSet.has(n.id)
    const cached = flowNodeCache.get(n.id)
    if (
      cached &&
      cached.data === n.data &&
      cached.position === n.position &&
      cached.selected === selected &&
      cached.type === n.type
    ) {
      return cached
    }
    const mapped = {
      id: n.id,
      type: n.type,
      position: n.position,
      data: n.data,
      selected,
      ...(n.type === 'text' || n.type === 'script'
        ? { dragHandle: '.ff-text-drag' as const }
        : {}),
    }
    flowNodeCache.set(n.id, mapped)
    return mapped
  })
  for (const id of flowNodeCache.keys()) {
    if (!nextIds.has(id)) flowNodeCache.delete(id)
  }
  return list
})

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
  if (shouldSuppressCanvasClick()) return
  const id = String(ev.node.id)
  const native = ev.event as MouseEvent | undefined
  if (native?.shiftKey || native?.metaKey || native?.ctrlKey) {
    canvas.toggleSelectNode(id)
  } else {
    canvas.selectNode(id)
  }
  // 点选模块本身不自动聚焦输入框；只有点到可编辑区才保持焦点
  blurActiveEditableUnless(ev.event?.target ?? null)
}

function onPaneClick() {
  if (shouldSuppressCanvasClick()) return
  canvas.selectNode(null)
  dropPortMenu.value = null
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

  // 从左侧 context 拉到其它模块：语义是加上游 → 反转为 其它 → 当前
  if (sourceHandle === 'context') {
    source = connection.target
    target = connection.source
    sourceHandle = 'out'
    targetHandle = 'ref'
  } else {
    if (!targetHandle || targetHandle === 'context' || targetHandle === 'out') {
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

function onConnectStart(
  params: OnConnectStartParams | (OnConnectStartParams & { event?: MouseEvent | TouchEvent }),
) {
  connectStart = {
    nodeId: params.nodeId,
    handleId: params.handleId ?? null,
    handleType: params.handleType,
  }
  connectSucceeded = false
  dropPortMenu.value = null
  const ev = 'event' in params ? params.event : undefined
  connectStartClient = ev ? eventClientPos(ev) : null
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
  return canConnectKinds(source.type, target.type, source.data)
}

/** 松手时：连到模块则建连；空白处由端口拖拽弹上下游菜单 */
function onConnectEnd(event?: MouseEvent | TouchEvent) {
  const start = connectStart
  const startPos = connectStartClient
  connectStart = null
  connectStartClient = null
  if (connectSucceeded || !start?.nodeId || !event) return

  const { x: clientX, y: clientY } = eventClientPos(event)

  const under = document.elementFromPoint(clientX, clientY)
  // 忽略连线预览/菜单等，只认真正的节点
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
    // 必须标记成功，否则 TextNode 松手逻辑会再弹「添加上下文」菜单
    if (commitConnection(draft)) {
      connectSucceeded = true
      return
    }
  }

  // 空白松手：Shell 已调度弹菜单；此处兜底 context / out
  const dragged =
    !!startPos &&
    Math.hypot(clientX - startPos.x, clientY - startPos.y) >= CONNECT_DRAG_THRESHOLD
  if (
    dragged &&
    !connectSucceeded &&
    (start.handleId === 'context' || start.handleId === 'out')
  ) {
    suppressCanvasClickUntil = Date.now() + 500
    openDropPortMenu(
      start.nodeId,
      start.handleId === 'context' ? 'ref' : 'out',
      clientX,
      clientY,
    )
  }
}

function onDropPortPick(kind: CanvasNodeKind) {
  const drop = dropPortMenu.value
  dropPortMenu.value = null
  if (!drop) return
  const node =
    drop.side === 'ref'
      ? canvas.addParamUpstream(drop.nodeId, kind, { x: drop.flowX, y: drop.flowY })
      : canvas.addParamDownstream(drop.nodeId, kind, { x: drop.flowX, y: drop.flowY })
  if (node) {
    queueMicrotask(() => canvas.selectNode(node.id))
  }
  void canvas.persist()
}

function onDropPortAction(actionId: string) {
  const drop = dropPortMenu.value
  dropPortMenu.value = null
  if (!drop) return
  void runPortAction(drop.nodeId, drop.side, actionId, {
    x: drop.flowX,
    y: drop.flowY,
  })
}

function onNodesChange(changes: NodeChange[]) {
  const selectChanges = changes.filter((c) => c.type === 'select')
  if (selectChanges.length) {
    const next = new Set(canvas.selectedNodeIds.value)
    for (const c of selectChanges) {
      if (c.type !== 'select') continue
      if (c.selected) next.add(c.id)
      else next.delete(c.id)
    }
    canvas.setSelectedNodes([...next])
  }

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

onNodeDragStart((payload: NodeDragEvent) => {
  nodeDragging.value = true
  const id = payload.node?.id
  if (!id) return
  const sid = String(id)
  // 拖动未在多选内的节点时，改为单选该节点
  if (!canvas.selectedNodeIds.value.includes(sid)) {
    canvas.selectNode(sid)
  }
})

onNodeDragStop((payload: NodeDragEvent) => {
  nodeDragging.value = false
  const { node } = payload
  const sid = String(node.id)
  // 多选拖动时 Vue Flow 会一并移动，此处至少写回当前节点；其余靠 nodes-change/position 后续完善
  canvas.updateNodePosition(sid, {
    x: node.position.x,
    y: node.position.y,
  })
  if (payload.nodes?.length) {
    for (const n of payload.nodes) {
      canvas.updateNodePosition(String(n.id), { x: n.position.x, y: n.position.y })
    }
  }
  void canvas.persist({ flush: true })
})

/** 新建节点落在当前视口中心，避免平移后从原点落点导致“加了找不到” */
function viewportCenterFlowPos(kind: CanvasNodeKind) {
  const vp = viewport.value
  const board = boardRef.value
  if (!board || !vp) return undefined
  const rect = board.getBoundingClientRect()
  const center = clientToFlowPos(rect.left + rect.width / 2, rect.top + rect.height / 2)
  const size = defaultSizeFor(kind)
  // 轻微抖动，连续添加时不至于完全重叠
  return {
    x: center.x - size.width / 2 + (Math.random() - 0.5) * 48,
    y: center.y - size.height / 2 + (Math.random() - 0.5) * 48,
  }
}

function onAdd(kind: CanvasNodeKind) {
  canvas.addNode(kind, viewportCenterFlowPos(kind))
  void canvas.persist()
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

async function onFocusNode(ev: Event) {
  const nodeId = (ev as CustomEvent<{ nodeId?: string }>).detail?.nodeId
  if (!nodeId) return
  canvas.selectNode(nodeId)
  await nextTick()
  try {
    await fitView({
      nodes: [nodeId],
      padding: 0.45,
      duration: 280,
      maxZoom: DEFAULT_ZOOM,
    })
  } catch {
    /* vue-flow 尚未挂载节点时忽略 */
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('ff-canvas-focus-node', onFocusNode)
  // capture + non-passive：拦截触控板 pinch（ctrl+wheel），并避免浏览器页级缩放
  boardRef.value?.addEventListener('wheel', onBoardWheel, { passive: false, capture: true })
  applyDefaultZoom()
})

/** 无论从哪进入、是否有历史视口，进入画布一律 50% */
function applyDefaultZoom() {
  const vp = canvas.doc.value?.viewport
  void setViewport({ x: vp?.x ?? 0, y: vp?.y ?? 0, zoom: DEFAULT_ZOOM })
}

watch(
  () => canvas.doc.value?.id,
  async (id) => {
    if (!id) return
    await nextTick()
    applyDefaultZoom()
  },
)
onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('ff-canvas-focus-node', onFocusNode)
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
      :default-viewport="defaultViewport"
      :delete-key-code="null"
      :is-valid-connection="isValidConnection"
      :connection-radius="CONNECTION_RADIUS"
      :connection-line-style="connectionLineStyle"
      :connect-on-click="false"
      :pan-on-scroll="false"
      :zoom-on-scroll="false"
      :zoom-on-pinch="false"
      :pan-on-drag="[2]"
      :zoom-on-double-click="false"
      :only-render-visible-elements="true"
      selection-on-drag
      :multi-selection-key-code="['Shift', 'Meta', 'Control']"
      nodes-draggable
      nodes-selectable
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
      <MiniMap v-if="showMiniMap" pannable zoomable position="bottom-left" />

      <FloatErrorBoundary :reset-key="activeNode?.id">
        <NodeTopHost v-if="showTopConsole" :node="activeNode" />
      </FloatErrorBoundary>
      <FloatErrorBoundary :reset-key="activeNode?.id">
        <NodeEditHost v-if="showGenBar" :node="activeNode" />
      </FloatErrorBoundary>
    </VueFlow>

    <SelectionActionBar :node-ids="selectionIds" :enabled="showSelectionBar" />

    <CanvasEmptyQuickAdd v-if="isEmpty" @add="onAdd" />

    <AddPortMenu
      :open="!!dropPortMenu"
      :side="dropPortMenu?.side || 'ref'"
      :kinds="dropPortKinds"
      :actions="dropPortActions"
      :title-key="dropPortTitleKey"
      :anchor-point="
        dropPortMenu
          ? { x: dropPortMenu.clientX, y: dropPortMenu.clientY }
          : null
      "
      @pick="onDropPortPick"
      @action="onDropPortAction"
      @close="dropPortMenu = null"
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
  background: color-mix(in srgb, var(--sidebar-bg) 92%, transparent) !important;
  border: 1px solid var(--border) !important;
  border-radius: 12px !important;
  overflow: hidden;
  box-shadow: 0 10px 28px var(--shadow);
  /* 浮在左下角工具条上方，对齐定位按钮区域 */
  margin-bottom: 72px !important;
  margin-left: 16px !important;
  z-index: 9990 !important;
}
:deep(.vue-flow__node) {
  font-size: var(--ff-node-font-size, 15px);
}
/* 文本节点的操作栏在节点内部，拖动时也统一隐藏 */
:deep(.vue-flow__node.dragging .ff-text-toolbar-wrap) {
  visibility: hidden !important;
  pointer-events: none !important;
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
  width: 28px;
  height: 28px;
  transform: translate(-50%, -50%) translateX(-34px);
  border-radius: 50%;
  border: 1px solid #e4e4e7;
  background: #ffffff;
  color: #a1a1aa;
  font-size: 16px;
  font-weight: 500;
  display: grid;
  place-items: center;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.06);
  opacity: 0;
  pointer-events: auto;
  cursor: crosshair;
  transition: opacity 0.15s, border-color 0.15s, color 0.15s, background 0.15s;
}
:root[data-theme='dark'] :deep(.vue-flow__handle.ff-handle-plus-anchor .ff-handle-plus-face) {
  border: 1.5px solid #6b7280;
  background: #2a3140;
  color: #e5e7eb;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
}
:deep(.vue-flow__handle.ff-handle-plus-anchor .ff-handle-plus-face.is-right) {
  transform: translate(-50%, -50%) translateX(34px);
}
/* 扩大可拖热区，避免只能点到 1px 锚点 */
:deep(.vue-flow__handle.ff-handle-plus-anchor .ff-handle-plus-face::before) {
  content: '';
  position: absolute;
  inset: -12px;
  border-radius: 999px;
}
:deep(.vue-flow__node:hover .ff-handle-plus-face),
:deep(.vue-flow__node.selected .ff-handle-plus-face) {
  opacity: 1;
}

/* 多选包围框 */
:deep(.vue-flow__nodesselection-rect) {
  border: 1.5px dashed rgba(255, 255, 255, 0.85) !important;
  background: transparent !important;
  border-radius: 4px;
}
:root[data-theme='light'] :deep(.vue-flow__nodesselection-rect) {
  border-color: rgba(15, 23, 42, 0.55) !important;
}
:deep(.vue-flow__selection) {
  background: color-mix(in srgb, var(--nav-active-solid) 12%, transparent) !important;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid) 55%, transparent) !important;
}
/* 选中/连接中也不变色 */
:deep(.vue-flow__handle.ff-handle-plus-anchor.connecting .ff-handle-plus-face),
:deep(.vue-flow__handle.ff-handle-plus-anchor.valid .ff-handle-plus-face),
:deep(.vue-flow__node.selected .ff-handle-plus-face) {
  border-color: #e4e4e7;
  background: #ffffff;
  color: #a1a1aa;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.06);
}
:root[data-theme='dark'] :deep(.vue-flow__handle.ff-handle-plus-anchor.connecting .ff-handle-plus-face),
:root[data-theme='dark'] :deep(.vue-flow__handle.ff-handle-plus-anchor.valid .ff-handle-plus-face),
:root[data-theme='dark'] :deep(.vue-flow__node.selected .ff-handle-plus-face) {
  border-color: var(--primary-border);
  background: #2a3140;
  color: #e5e7eb;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
}
:deep(.vue-flow__handle.ff-handle-frame) {
  background: transparent !important;
  border: none !important;
}
</style>
