import { computed, ref } from 'vue'
import type {
  CanvasDocument,
  CanvasFlowEdge,
  CanvasFlowNode,
  CanvasIncomingRef,
  CanvasNodeData,
  CanvasNodeKind,
  CanvasTargetHandle,
} from '@/types/canvas'
import { createEmptyNodeData, isTextParamSourceKind } from '@/types/canvas'
import { canGenerateKind } from '@/canvas/registry'
import { canvasService } from '@/api/services/canvasService'

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function plainFromHtml(raw?: string) {
  if (!raw) return ''
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const doc = ref<CanvasDocument | null>(null)
const loading = ref(false)
const selectedNodeId = ref<string | null>(null)
const addPanelOpen = ref(false)

/** 自由创作画布文档状态 — 与 Pipeline composable 隔离 */
export function useCanvasDocument() {
  const nodes = computed({
    get: () => doc.value?.nodes ?? [],
    set: (list: CanvasFlowNode[]) => {
      if (!doc.value) return
      doc.value = { ...doc.value, nodes: list, updatedAt: new Date().toISOString() }
    },
  })

  const edges = computed({
    get: () => doc.value?.edges ?? [],
    set: (list: CanvasFlowEdge[]) => {
      if (!doc.value) return
      doc.value = { ...doc.value, edges: list, updatedAt: new Date().toISOString() }
    },
  })

  const selectedNode = computed(() =>
    nodes.value.find((n) => n.id === selectedNodeId.value) ?? null,
  )

  async function load(id?: string) {
    loading.value = true
    try {
      doc.value = await canvasService.getOrCreate(id)
      selectedNodeId.value = doc.value.nodes[0]?.id ?? null
    } finally {
      loading.value = false
    }
  }

  function setTitle(title: string) {
    if (!doc.value) return
    doc.value = { ...doc.value, title, updatedAt: new Date().toISOString() }
  }

  function setAspectRatio(aspectRatio: string) {
    if (!doc.value) return
    doc.value = { ...doc.value, aspectRatio, updatedAt: new Date().toISOString() }
  }

  function setViewport(viewport: CanvasDocument['viewport']) {
    if (!doc.value) return
    doc.value = { ...doc.value, viewport }
  }

  function selectNode(id: string | null) {
    selectedNodeId.value = id
  }

  function addNode(kind: CanvasNodeKind, position?: { x: number; y: number }) {
    if (!doc.value) return
    const i = nodes.value.length
    const node: CanvasFlowNode = {
      id: uid(kind),
      type: kind,
      position: position ?? {
        x: 140 + (i % 4) * 480 + Math.random() * 40,
        y: 120 + Math.floor(i / 4) * 240 + Math.random() * 30,
      },
      data: createEmptyNodeData(kind, kind),
    }
    nodes.value = [...nodes.value, node]
    selectedNodeId.value = node.id
    addPanelOpen.value = false
    return node
  }

  /** 节点占位宽度 + 扩展钮 + 连线空隙，扩链时用，避免黏连 */
  function besideOffsetX(kind: CanvasNodeKind, width?: number) {
    const base = width ?? (kind === 'text' ? 360 : 260)
    const pad = kind === 'text' ? 160 : 100
    return base + pad
  }

  function addNodeBeside(sourceId: string, side: 'left' | 'right', kind?: CanvasNodeKind) {
    const source = nodes.value.find((n) => n.id === sourceId)
    if (!source) return
    const nextKind = kind ?? (source.type === 'image' ? 'video' : source.type)
    const step = Math.max(
      besideOffsetX(source.type, source.data?.width),
      besideOffsetX(nextKind),
    )
    const offsetX = side === 'right' ? step : -step
    const node = addNode(nextKind, {
      x: source.position.x + offsetX,
      y: source.position.y,
    })
    if (!node) return
    const targetHandle: CanvasTargetHandle =
      nextKind === 'video' && source.type === 'image'
        ? side === 'left'
          ? 'firstFrame'
          : 'lastFrame'
        : 'ref'
    // 左侧扩链：新节点 → 源节点；右侧：源 → 新节点，保证连线从左到右
    if (side === 'left') {
      connect(node.id, source.id, 'out', 'ref')
    } else {
      connect(source.id, node.id, 'out', targetHandle)
    }
    selectedNodeId.value = node.id
    return node
  }

  function connect(
    source: string,
    target: string,
    sourceHandle = 'out',
    targetHandle: CanvasTargetHandle = 'ref',
  ) {
    if (source === target) return
    const id = `e-${source}-${targetHandle}-${target}`
    if (edges.value.some((e) => e.id === id)) return
    edges.value = [
      ...edges.value,
      { id, source, target, sourceHandle, targetHandle },
    ]
  }

  function onConnect(params: {
    source: string
    target: string
    sourceHandle?: string | null
    targetHandle?: string | null
  }) {
    const sourceNode = nodes.value.find((n) => n.id === params.source)
    const targetNode = nodes.value.find((n) => n.id === params.target)
    if (!sourceNode || !targetNode) return
    // 文本节点参数口：仅接受文本 / 图片上游
    if (targetNode.type === 'text' && !isTextParamSourceKind(sourceNode.type)) return
    connect(
      params.source,
      params.target,
      params.sourceHandle ?? 'out',
      (params.targetHandle as CanvasTargetHandle) || 'ref',
    )
  }

  function getIncomingRefs(nodeId: string): CanvasIncomingRef[] {
    return edges.value
      .filter((e) => e.target === nodeId)
      .map((e) => {
        const src = nodes.value.find((n) => n.id === e.source)
        if (!src) return null
        return {
          edgeId: e.id,
          sourceId: src.id,
          kind: src.type,
          handle: (e.targetHandle ?? 'ref') as CanvasTargetHandle,
          title: src.data.title || src.type,
          mediaUrl: src.data.mediaUrl ?? src.data.thumbUrl,
          bodyText: plainFromHtml(src.data.bodyText),
          prompt: src.data.prompt,
        } satisfies CanvasIncomingRef
      })
      .filter((r): r is CanvasIncomingRef => !!r)
  }

  /** 在目标节点左侧新建文本/图片参数节点并连线 */
  function addParamUpstream(
    targetId: string,
    kind: 'text' | 'image',
    at?: { x: number; y: number },
  ) {
    const target = nodes.value.find((n) => n.id === targetId)
    if (!target) return
    const incoming = edges.value.filter((e) => e.target === targetId)
    const defaultW = kind === 'text' ? 360 : 260
    const defaultH = kind === 'text' ? 220 : 220
    const position = at
      ? { x: at.x - defaultW / 2, y: at.y - defaultH / 2 }
      : {
          x: target.position.x - besideOffsetX(kind, target.data?.width),
          y: target.position.y + incoming.length * 190,
        }
    const node = addNode(kind, position)
    if (!node) return
    connect(node.id, target.id, 'out', 'ref')
    // addNode 已选中新建模块，保持选中以便继续编辑
    return node
  }

  function updateNodeData(id: string, patch: Partial<CanvasNodeData>) {
    nodes.value = nodes.value.map((n) =>
      n.id === id ? { ...n, data: { ...n.data, ...patch } } : n,
    )
  }

  function removeNode(id: string) {
    nodes.value = nodes.value.filter((n) => n.id !== id)
    edges.value = edges.value.filter((e) => e.source !== id && e.target !== id)
    if (selectedNodeId.value === id) {
      selectedNodeId.value = nodes.value[0]?.id ?? null
    }
  }

  function removeEdge(id: string) {
    edges.value = edges.value.filter((e) => e.id !== id)
  }

  function fitHintNodes() {
    return nodes.value
  }

  async function generateSelected() {
    const node = selectedNode.value
    if (!node || node.data.status === 'running') return
    if (!canGenerateKind(node.type)) return
    updateNodeData(node.id, { status: 'running', errorMessage: undefined })
    try {
      const incoming = getIncomingRefs(node.id)
      const result = await canvasService.mockGenerate({
        kind: node.type,
        prompt: node.data.prompt || node.data.bodyText || node.data.title,
        model: node.data.model,
        ratio: node.data.ratio,
        duration: node.data.duration,
        refs: incoming.map((r) => ({
          handle: r.handle,
          sourceId: r.sourceId,
          kind: r.kind,
          mediaUrl: r.mediaUrl,
          title: r.title,
          bodyText: r.bodyText,
          prompt: r.prompt,
        })),
      })
      updateNodeData(node.id, {
        status: 'ready',
        mediaUrl: result.mediaUrl,
        thumbUrl: result.thumbUrl,
        bodyText: result.bodyText ?? node.data.bodyText,
      })
    } catch (err) {
      updateNodeData(node.id, {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : 'generate failed',
      })
    }
  }

  async function persist() {
    if (!doc.value) return
    await canvasService.save(doc.value)
  }

  return {
    doc,
    loading,
    nodes,
    edges,
    selectedNodeId,
    selectedNode,
    addPanelOpen,
    load,
    setTitle,
    setAspectRatio,
    setViewport,
    selectNode,
    addNode,
    addNodeBeside,
    addParamUpstream,
    getIncomingRefs,
    onConnect,
    updateNodeData,
    removeNode,
    removeEdge,
    fitHintNodes,
    generateSelected,
    persist,
  }
}
