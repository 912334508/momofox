import { computed, ref } from 'vue'
import type {
  CanvasDocument,
  CanvasFlowEdge,
  CanvasFlowNode,
  CanvasIncomingRef,
  CanvasNodeData,
  CanvasNodeKind,
  CanvasScriptAssetAction,
  CanvasAssetGraphResponse,
  CanvasTargetHandle,
} from '@/types/canvas'
import { createEmptyNodeData, defaultSizeFor, isCanvasRefParamKind } from '@/types/canvas'
import { canConnectKinds, canGenerateKind, getPortMenu } from '@/canvas/registry'
import { runNode } from '@/canvas/engine'
import { canvasService, type CanvasDocScope } from '@/api/services/canvasService'
import { canvasAssetService } from '@/api/services/canvasAssetService'
import { canvasStoryboardService } from '@/api/services/canvasStoryboardService'
import { listStoryboardShotOuts, storyboardPromptForVideo } from '@/canvas/storyboardModel'
import { i18n } from '@/i18n'
import { randomCanvasTestImage } from '@/data/mock/canvas-test-images'
import { layoutCanvasNodes, type CanvasLayoutDirection } from '@/canvas/layoutCanvas'
import { syncEpisodeCanvasBodyToAnalysis } from '@/canvas/projectCanvasAdapter'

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

const storyboardBusy = new Set<string>()

const doc = ref<CanvasDocument | null>(null)
const loading = ref(false)
const selectedNodeId = ref<string | null>(null)
/** 多选列表；末项与 selectedNodeId 对齐 */
const selectedNodeIds = ref<string[]>([])
const addPanelOpen = ref(false)
const docScope = ref<CanvasDocScope>({ mode: 'free' })

function applySelection(ids: string[]) {
  const unique: string[] = []
  const seen = new Set<string>()
  for (const id of ids) {
    if (!id || seen.has(id)) continue
    seen.add(id)
    unique.push(id)
  }
  selectedNodeIds.value = unique
  selectedNodeId.value = unique[unique.length - 1] ?? null
}

/** 自由创作 / 剧集画布文档状态 — 剧集按 projectId+episodeId 隔离落盘 */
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

  async function load(idOrScope?: string | CanvasDocScope) {
    loading.value = true
    try {
      const scope: CanvasDocScope =
        !idOrScope
          ? { mode: 'free' }
          : typeof idOrScope === 'string'
            ? idOrScope.includes(':')
              ? (() => {
                  const [projectId, episodeId] = idOrScope.split(':')
                  return projectId && episodeId
                    ? { mode: 'episode' as const, projectId, episodeId }
                    : { mode: 'free' as const }
                })()
              : { mode: 'free' }
            : idOrScope
      docScope.value = scope
      doc.value = await canvasService.getOrCreate(scope)
      applySelection(doc.value.nodes[0]?.id ? [doc.value.nodes[0].id] : [])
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

  function setStyleLabel(styleLabel: string) {
    if (!doc.value) return
    doc.value = { ...doc.value, styleLabel, updatedAt: new Date().toISOString() }
  }

  function setViewport(viewport: CanvasDocument['viewport']) {
    if (!doc.value) return
    doc.value = { ...doc.value, viewport }
  }

  function selectNode(id: string | null) {
    applySelection(id ? [id] : [])
  }

  function setSelectedNodes(ids: string[]) {
    applySelection(ids)
  }

  function toggleSelectNode(id: string) {
    const set = new Set(selectedNodeIds.value)
    if (set.has(id)) set.delete(id)
    else set.add(id)
    applySelection([...set])
  }

  function addNode(
    kind: CanvasNodeKind,
    position?: { x: number; y: number },
    dataPatch?: Partial<CanvasNodeData>,
  ) {
    if (!doc.value) return
    const i = nodes.value.length
    const data = { ...createEmptyNodeData(kind, dataPatch?.title || kind), ...dataPatch }
    if ((kind === 'image' || kind === 'character' || kind === 'scene' || kind === 'prop') && !data.mediaUrl && !data.thumbUrl) {
      const category =
        kind === 'character' ? 'character' : kind === 'scene' ? 'scene' : kind === 'prop' ? 'prop' : undefined
      const { url } = randomCanvasTestImage(category)
      data.mediaUrl = url
      data.thumbUrl = url
    }
    const node: CanvasFlowNode = {
      id: uid(kind),
      type: kind,
      position: position ?? {
        x: 140 + (i % 4) * 480 + Math.random() * 40,
        y: 120 + Math.floor(i / 4) * 240 + Math.random() * 30,
      },
      data,
    }
    nodes.value = [...nodes.value, node]
    applySelection([node.id])
    addPanelOpen.value = false
    return node
  }

  /** 节点占位宽度 + 扩展钮 + 连线空隙，扩链时用，避免黏连 */
  function besideOffsetX(kind: CanvasNodeKind, width?: number) {
    const base = width ?? defaultSizeFor(kind).width
    const pad = kind === 'text' || kind === 'script' ? 160 : kind === 'assetGroup' ? 200 : 100
    return base + pad
  }

  function addNodeBeside(sourceId: string, side: 'left' | 'right', kind?: CanvasNodeKind) {
    const source = nodes.value.find((n) => n.id === sourceId)
    if (!source) return
    const nextKind =
      kind ?? (source.type === 'image' || source.type === 'prop' ? 'video' : source.type)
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
      nextKind === 'video' && (source.type === 'image' || source.type === 'prop')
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
    applySelection([node.id])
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
    if (!canConnectKinds(sourceNode.type, targetNode.type, sourceNode.data)) return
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
      .map<CanvasIncomingRef | null>((e) => {
        const src = nodes.value.find((n) => n.id === e.source)
        // 资产分类 / 资产组仅作结构枢纽，不可作为 @ 引用参数
        if (!src || !isCanvasRefParamKind(src.type)) return null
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

  /** 在目标节点左侧新建上游节点并连到 ref */
  function addParamUpstream(
    targetId: string,
    kind: CanvasNodeKind,
    at?: { x: number; y: number },
    dataPatch?: Partial<CanvasNodeData>,
  ) {
    const target = nodes.value.find((n) => n.id === targetId)
    if (!target) return
    if (!getPortMenu(target.type, 'ref', target.data).includes(kind)) return
    const incoming = edges.value.filter((e) => e.target === targetId)
    const { width: defaultW, height: defaultH } = defaultSizeFor(kind)
    const position = at
      ? { x: at.x - defaultW / 2, y: at.y - defaultH / 2 }
      : {
          x: target.position.x - besideOffsetX(kind, target.data?.width),
          y: target.position.y + incoming.length * 190,
        }
    const node = addNode(kind, position, dataPatch)
    if (!node) return
    connect(node.id, target.id, 'out', 'ref')
    return node
  }

  /** 在源节点右侧新建下游节点并由 out 连出 */
  function addParamDownstream(
    sourceId: string,
    kind: CanvasNodeKind,
    at?: { x: number; y: number },
    dataPatch?: Partial<CanvasNodeData>,
  ) {
    const source = nodes.value.find((n) => n.id === sourceId)
    if (!source) return
    if (!getPortMenu(source.type, 'out', source.data).includes(kind)) return
    const outgoing = edges.value.filter((e) => e.source === sourceId)
    const { width: defaultW, height: defaultH } = defaultSizeFor(kind)
    const position = at
      ? { x: at.x - defaultW / 2, y: at.y - defaultH / 2 }
      : {
          x: source.position.x + besideOffsetX(source.type, source.data?.width),
          y: source.position.y + outgoing.length * 190,
        }
    const node = addNode(kind, position, dataPatch)
    if (!node) return
    const targetHandle: CanvasTargetHandle =
      kind === 'video' && (source.type === 'image' || source.type === 'prop')
        ? 'firstFrame'
        : 'ref'
    connect(source.id, node.id, 'out', targetHandle)
    return node
  }

  function updateNodeData(id: string, patch: Partial<CanvasNodeData>) {
    if (!doc.value) return
    const list = doc.value.nodes
    const idx = list.findIndex((n) => n.id === id)
    if (idx < 0) return
    const prev = list[idx]
    // 单点替换：其它节点保持同一对象引用，降低无关重渲染
    const nextList = list.slice()
    nextList[idx] = { ...prev, data: { ...prev.data, ...patch } }
    doc.value = { ...doc.value, nodes: nextList, updatedAt: new Date().toISOString() }
  }

  function updateNodePosition(id: string, position: { x: number; y: number }) {
    if (!doc.value) return
    const list = doc.value.nodes
    const idx = list.findIndex((n) => n.id === id)
    if (idx < 0) return
    const prev = list[idx]
    const nextList = list.slice()
    nextList[idx] = { ...prev, position: { x: position.x, y: position.y } }
    doc.value = { ...doc.value, nodes: nextList, updatedAt: new Date().toISOString() }
  }

  /** 自动整理画布节点排版（dagre）；返回是否有变更 */
  function applyAutoLayout(direction: CanvasLayoutDirection = 'LR') {
    if (!doc.value || !doc.value.nodes.length) return false
    const nextNodes = layoutCanvasNodes(doc.value.nodes, doc.value.edges, direction)
    doc.value = {
      ...doc.value,
      nodes: nextNodes,
      updatedAt: new Date().toISOString(),
    }
    return true
  }

  function spawnAssetGraph(
    sourceId: string,
    response: CanvasAssetGraphResponse,
    includeItems: boolean,
    at?: { x: number; y: number },
  ) {
    const source = nodes.value.find((node) => node.id === sourceId)
    if (!source || source.type !== 'script') return

    const categorySize = defaultSizeFor('assetCategory')
    const categoryX = at
      ? at.x - categorySize.width / 2
      : source.position.x + besideOffsetX(source.type, source.data.width) + 80
    const itemX = categoryX + defaultSizeFor('assetCategory').width + 180
    let cursorY = at ? at.y - categorySize.height / 2 : source.position.y
    let firstCategoryId: string | null = null

    for (const category of response.categories) {
      const items = includeItems ? category.items : []
      const itemStep = 190
      const blockHeight = Math.max(190, items.length * itemStep)
      const categoryNode = addNode(
        'assetCategory',
        {
          x: categoryX,
          y: cursorY + (blockHeight - defaultSizeFor('assetCategory').height) / 2,
        },
        {
          title: category.label,
          status: 'ready',
          assetCategory: {
            id: category.id,
            label: category.label,
            icon: category.icon,
            defaultNodeKind: category.defaultNodeKind,
            outputNodeKinds: category.outputNodeKinds,
          },
        },
      )
      if (!categoryNode) continue
      firstCategoryId ??= categoryNode.id
      connect(source.id, categoryNode.id)

      items.forEach((item, index) => {
        const itemNode = addNode(
          item.nodeKind,
          { x: itemX, y: cursorY + index * itemStep },
          {
            title: item.name,
            prompt: item.prompt ?? '',
            mediaUrl: item.mediaUrl,
            thumbUrl: item.thumbUrl,
            ratio: item.ratio,
            styleLabel: item.styleLabel,
          },
        )
        if (itemNode) connect(categoryNode.id, itemNode.id)
      })
      cursorY += blockHeight + 70
    }

    if (firstCategoryId) applySelection([firstCategoryId])
  }

  function spawnScriptAssetGroup(sourceId: string, at?: { x: number; y: number }) {
    const source = nodes.value.find((node) => node.id === sourceId)
    if (!source || source.type !== 'script') return

    const existing = edges.value.find((edge) => {
      if (edge.source !== sourceId) return false
      const target = nodes.value.find((node) => node.id === edge.target)
      return target?.type === 'assetGroup'
    })
    if (existing) {
      applySelection([existing.target])
      return
    }

    const size = defaultSizeFor('assetGroup')
    const position = at
      ? { x: at.x - size.width / 2, y: at.y - size.height / 2 }
      : {
          x: source.position.x + besideOffsetX(source.type, source.data.width),
          y: source.position.y,
        }
    const group = addNode('assetGroup', position)
    if (!group) return
    connect(source.id, group.id)
    applySelection([group.id])
  }

  async function runScriptAssetAction(
    sourceId: string,
    action: CanvasScriptAssetAction,
    at?: { x: number; y: number },
  ) {
    const source = nodes.value.find((node) => node.id === sourceId)
    if (!source || source.type !== 'script') return
    if (source.data.scriptAssetStatus === 'running') return

    if (action === 'assetGroup') {
      spawnScriptAssetGroup(sourceId, at)
      await persist({ flush: true })
      return
    }

    updateNodeData(sourceId, {
      scriptAssetStatus: 'running',
      errorMessage: undefined,
    })
    await persist({ flush: true })

    try {
      const response = await canvasAssetService.decomposeScript(
        plainFromHtml(source.data.bodyText),
      )
      spawnAssetGraph(sourceId, response, true, at)
      updateNodeData(sourceId, { scriptAssetStatus: 'ready' })
      await persist({ flush: true })
    } catch (error) {
      updateNodeData(sourceId, {
        scriptAssetStatus: 'error',
        errorMessage: error instanceof Error ? error.message : 'asset decompose failed',
      })
      await persist({ flush: true })
    }
  }

  async function runScriptStoryboard(sourceId: string, at?: { x: number; y: number }) {
    const source = nodes.value.find((node) => node.id === sourceId)
    if (!source || source.type !== 'script') return

    const existingEdge = edges.value.find((edge) => {
      if (edge.source !== sourceId) return false
      return nodes.value.some((node) => node.id === edge.target && node.type === 'storyboard')
    })
    const existingNode = existingEdge
      ? nodes.value.find((node) => node.id === existingEdge.target && node.type === 'storyboard')
      : undefined
    if (existingNode && existingNode.data.status !== 'error') {
      applySelection([existingNode.id])
      return
    }
    if (storyboardBusy.has(sourceId)) return
    storyboardBusy.add(sourceId)

    const size = defaultSizeFor('storyboard')
    const position = at
      ? { x: at.x - size.width / 2, y: at.y - size.height / 2 }
      : {
          x: source.position.x + besideOffsetX(source.type, source.data.width),
          y: source.position.y,
        }
    const node =
      existingNode ??
      addNode('storyboard', position, {
        title: source.data.title?.trim() || '分镜',
        status: 'running',
        storyboard: { projectName: '', episodes: [] },
      })
    if (!node) {
      storyboardBusy.delete(sourceId)
      return
    }
    if (existingNode) {
      updateNodeData(node.id, { status: 'running', errorMessage: undefined })
    } else {
      connect(source.id, node.id)
    }
    applySelection([node.id])
    await persist({ flush: true })

    try {
      const scope = docScope.value
      const payload = await canvasStoryboardService.generate({
        script: plainFromHtml(source.data.bodyText),
        scriptNodeId: source.id,
        projectId: scope.mode === 'episode' ? scope.projectId : undefined,
        episodeId: scope.mode === 'episode' ? scope.episodeId : undefined,
      })
      updateNodeData(node.id, {
        status: 'ready',
        title: payload.episodes[0]?.name || payload.projectName || node.data.title,
        storyboard: payload,
        errorMessage: undefined,
      })
      await persist({ flush: true })
    } catch (error) {
      updateNodeData(node.id, {
        status: 'error',
        errorMessage: error instanceof Error ? error.message : 'storyboard-generate-failed',
      })
      await persist({ flush: true })
    } finally {
      storyboardBusy.delete(sourceId)
    }
  }

  /** 按一条分镜新建（或回到已有）视频节点，并把该镜头提示词写入编辑框 */
  function runStoryboardShotVideo(sourceId: string, shotId: string, at?: { x: number; y: number }) {
    const source = nodes.value.find((node) => node.id === sourceId)
    if (!source || source.type !== 'storyboard' || !shotId) return
    const shot = listStoryboardShotOuts(source.data.storyboard).find((item) => item.id === shotId)
    if (!shot) return

    const existing = edges.value.find((edge) => {
      if (edge.source !== sourceId) return false
      const target = nodes.value.find((node) => node.id === edge.target && node.type === 'video')
      return target?.data.storyboardShotId === shotId
    })
    if (existing) {
      applySelection([existing.target])
      return
    }

    const narration = i18n.global.t('canvas.storyboard.narration')
    const size = defaultSizeFor('video')
    const outgoing = edges.value.filter((edge) => edge.source === sourceId)
    const position = at
      ? { x: at.x - size.width / 2, y: at.y - size.height / 2 }
      : {
          x: source.position.x + besideOffsetX(source.type, source.data.width),
          y: source.position.y + outgoing.length * (size.height + 36),
        }
    const node = addNode('video', position, {
      title: shot.name,
      prompt: storyboardPromptForVideo(shot.prompt, narration),
      duration: Math.max(1, Math.round(shot.durationSec || 0) || 4),
      status: 'idle',
      mediaUrl: '',
      thumbUrl: '',
      storyboardShotId: shotId,
    })
    if (!node) return
    connect(source.id, node.id, 'out', 'ref')
  }

  function removeNode(id: string) {
    if (!doc.value) return
    const nextNodes = doc.value.nodes.filter((n) => n.id !== id)
    const nextEdges = doc.value.edges.filter((e) => e.source !== id && e.target !== id)
    doc.value = {
      ...doc.value,
      nodes: nextNodes,
      edges: nextEdges,
      updatedAt: new Date().toISOString(),
    }
    if (selectedNodeIds.value.includes(id) || selectedNodeId.value === id) {
      applySelection(selectedNodeIds.value.filter((x) => x !== id))
      if (!selectedNodeId.value && nextNodes[0]) applySelection([nextNodes[0].id])
    }
  }

  function removeEdge(id: string) {
    if (!doc.value) return
    doc.value = {
      ...doc.value,
      edges: doc.value.edges.filter((e) => e.id !== id),
      updatedAt: new Date().toISOString(),
    }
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
      const { patch } = await runNode(node, incoming)
      updateNodeData(node.id, patch)
      await persist({ flush: true })
    } catch (err) {
      updateNodeData(node.id, {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : 'generate failed',
      })
      await persist({ flush: true })
    }
  }

  let persistTimer: ReturnType<typeof setTimeout> | null = null
  let persistQueued = false

  async function persistNow() {
    if (!doc.value) return
    await canvasService.save(doc.value, docScope.value)
    const scope = docScope.value
    if (scope.mode === 'episode') {
      const script = doc.value.nodes.find((n) => n.type === 'script')
      if (script && script.data.bodyText != null) {
        void syncEpisodeCanvasBodyToAnalysis(
          { projectId: scope.projectId, episodeId: scope.episodeId },
          script.data.bodyText,
        ).catch(() => {})
      }
    }
  }

  /** 合并写入；flush=true 立即落盘（拖拽结束 / 生成结束） */
  function persist(options?: { flush?: boolean }) {
    if (!doc.value) return Promise.resolve()
    if (options?.flush) {
      if (persistTimer) {
        clearTimeout(persistTimer)
        persistTimer = null
      }
      persistQueued = false
      return persistNow()
    }
    persistQueued = true
    if (persistTimer) return Promise.resolve()
    persistTimer = setTimeout(() => {
      persistTimer = null
      if (!persistQueued) return
      persistQueued = false
      void persistNow()
    }, 500)
    return Promise.resolve()
  }

  function exportWorkflowJson(pretty = true) {
    if (!doc.value) return ''
    return canvasService.exportJson(doc.value, pretty)
  }

  function importWorkflowJson(json: string, persistAfter = true) {
    const next = canvasService.importJson(json)
    doc.value = next
    applySelection(next.nodes[0]?.id ? [next.nodes[0].id] : [])
    if (persistAfter) void persist({ flush: true })
    return next
  }

  return {
    doc,
    loading,
    docScope,
    nodes,
    edges,
    selectedNodeId,
    selectedNodeIds,
    selectedNode,
    addPanelOpen,
    load,
    setTitle,
    setAspectRatio,
    setStyleLabel,
    setViewport,
    selectNode,
    setSelectedNodes,
    toggleSelectNode,
    addNode,
    addNodeBeside,
    addParamUpstream,
    addParamDownstream,
    getIncomingRefs,
    onConnect,
    updateNodeData,
    updateNodePosition,
    applyAutoLayout,
    removeNode,
    removeEdge,
    fitHintNodes,
    generateSelected,
    runScriptAssetAction,
    runScriptStoryboard,
    runStoryboardShotVideo,
    persist,
    exportWorkflowJson,
    importWorkflowJson,
  }
}
