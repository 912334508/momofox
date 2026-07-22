import { computed, ref } from 'vue'
import type {
  CanvasDocument,
  CanvasFlowEdge,
  CanvasFlowNode,
  CanvasNodeData,
  CanvasNodeKind,
  CanvasTargetHandle,
} from '@/types/canvas'
import { createEmptyNodeData } from '@/types/canvas'
import { canvasService } from '@/api/services/canvasService'

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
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

  function setViewport(viewport: CanvasDocument['viewport']) {
    if (!doc.value) return
    doc.value = { ...doc.value, viewport }
  }

  function selectNode(id: string | null) {
    selectedNodeId.value = id
  }

  function addNode(kind: CanvasNodeKind, position?: { x: number; y: number }) {
    if (!doc.value) return
    const titles: Record<CanvasNodeKind, string> = {
      text: 'Text',
      image: 'Image',
      video: 'Video',
      audio: 'Audio',
    }
    const node: CanvasFlowNode = {
      id: uid(kind),
      type: kind,
      position: position ?? {
        x: 120 + Math.random() * 280,
        y: 100 + Math.random() * 180,
      },
      data: createEmptyNodeData(kind, titles[kind]),
    }
    nodes.value = [...nodes.value, node]
    selectedNodeId.value = node.id
    addPanelOpen.value = false
    return node
  }

  function addNodeBeside(sourceId: string, side: 'left' | 'right', kind?: CanvasNodeKind) {
    const source = nodes.value.find((n) => n.id === sourceId)
    if (!source) return
    const nextKind = kind ?? (source.type === 'image' ? 'video' : source.type)
    const offsetX = side === 'right' ? 360 : -360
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
    connect(source.id, node.id, 'out', targetHandle)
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
    connect(
      params.source,
      params.target,
      params.sourceHandle ?? 'out',
      (params.targetHandle as CanvasTargetHandle) || 'ref',
    )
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

  function fitHintNodes() {
    return nodes.value
  }

  async function generateSelected() {
    const node = selectedNode.value
    if (!node || node.data.status === 'running') return
    updateNodeData(node.id, { status: 'running', errorMessage: undefined })
    try {
      const incoming = edges.value.filter((e) => e.target === node.id)
      const result = await canvasService.mockGenerate({
        kind: node.type,
        prompt: node.data.prompt || node.data.bodyText || node.data.title,
        model: node.data.model,
        ratio: node.data.ratio,
        duration: node.data.duration,
        refs: incoming.map((e) => {
          const src = nodes.value.find((n) => n.id === e.source)
          return {
            handle: e.targetHandle ?? 'ref',
            mediaUrl: src?.data.mediaUrl ?? src?.data.thumbUrl,
            title: src?.data.title,
          }
        }),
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
    setViewport,
    selectNode,
    addNode,
    addNodeBeside,
    onConnect,
    updateNodeData,
    removeNode,
    fitHintNodes,
    generateSelected,
    persist,
  }
}
