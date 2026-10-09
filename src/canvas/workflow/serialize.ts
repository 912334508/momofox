import type {
  CanvasDocument,
  CanvasFlowEdge,
  CanvasFlowNode,
  CanvasNodeData,
  CanvasNodeKind,
  CanvasTargetHandle,
} from '@/types/canvas'
import { createEmptyNodeData, defaultModelFor, defaultSizeFor } from '@/types/canvas'
import {
  WORKFLOW_SCHEMA_VERSION,
  type WorkflowDocument,
  type WorkflowEdge,
  type WorkflowNode,
  type WorkflowNodeConfig,
  type WorkflowSourcePort,
  type WorkflowTargetPort,
} from '@/canvas/workflow/types'
import { normalizeNodeConfig } from '@/canvas/workflow/normalizeConfig'

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback
}

function asNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

/** 运行时扁平 data → 已校验的按 kind config（Engine / 持久化共用） */
export function dataToConfig(type: CanvasNodeKind, data: CanvasNodeData): WorkflowNodeConfig {
  return normalizeNodeConfig(type, {
    kind: type,
    title: data.title || type,
    model: data.model || defaultModelFor(type),
    status: data.status || 'idle',
    errorMessage: data.errorMessage,
    note: data.note,
    prompt: data.prompt ?? '',
    bodyText: data.bodyText,
    textStyle: data.textStyle,
    cardColor: data.cardColor,
    ratio: data.ratio,
    duration: data.duration,
    resolution: data.resolution,
    refMode: data.refMode,
    seed: data.seed,
    styleLabel: data.styleLabel,
    mediaUrl: data.mediaUrl,
    thumbUrl: data.thumbUrl,
    deepThinking: data.deepThinking,
    categories: data.assetCategories,
    entities: data.assetEntities,
    activeCategoryId: data.activeAssetCategoryId,
    assetStatus: data.scriptAssetStatus,
    sourceKind: data.scriptSourceKind,
    sourceFileName: data.scriptSourceFileName,
    episodeCount: data.scriptEpisodeCount,
    category: data.assetCategory,
    storyboard: data.storyboard,
    videoTarget: data.storyboardVideoTarget,
    storyboardShotId: data.storyboardShotId,
  })
}

function configToData(type: CanvasNodeKind, config: WorkflowNodeConfig, size?: { width: number; height: number }): CanvasNodeData {
  const defaults = createEmptyNodeData(type, config.title || type)
  const width = size?.width ?? defaults.width
  const height = size?.height ?? defaults.height

  const shared: CanvasNodeData = {
    ...defaults,
    title: config.title || type,
    model: config.model || defaultModelFor(type),
    status: config.status || 'idle',
    errorMessage: config.errorMessage,
    note: config.note,
    width,
    height,
  }

  switch (config.kind) {
    case 'text':
      return {
        ...shared,
        prompt: config.prompt,
        bodyText: config.bodyText,
        textStyle: config.textStyle,
        cardColor: config.cardColor,
        deepThinking: config.deepThinking,
      }
    case 'script':
      return {
        ...shared,
        prompt: config.prompt,
        bodyText: config.bodyText,
        textStyle: config.textStyle,
        cardColor: config.cardColor,
        scriptAssetStatus: config.assetStatus,
        scriptSourceKind: config.sourceKind,
        scriptSourceFileName: config.sourceFileName,
        scriptEpisodeCount: config.episodeCount,
        deepThinking: config.deepThinking,
      }
    case 'image':
      return {
        ...shared,
        prompt: config.prompt,
        ratio: config.ratio,
        styleLabel: config.styleLabel,
        mediaUrl: config.mediaUrl,
        thumbUrl: config.thumbUrl,
      }
    case 'prop':
      return {
        ...shared,
        prompt: config.prompt,
        ratio: config.ratio,
        styleLabel: config.styleLabel,
        mediaUrl: config.mediaUrl,
        thumbUrl: config.thumbUrl,
      }
    case 'video':
      return {
        ...shared,
        prompt: config.prompt,
        ratio: config.ratio,
        duration: config.duration,
        resolution: config.resolution,
        refMode: config.refMode,
        seed: config.seed,
        styleLabel: config.styleLabel,
        mediaUrl: config.mediaUrl,
        thumbUrl: config.thumbUrl,
        storyboardShotId: config.storyboardShotId,
      }
    case 'audio':
      return {
        ...shared,
        prompt: config.prompt,
        mediaUrl: config.mediaUrl,
      }
    case 'assetGroup':
      return {
        ...shared,
        assetCategories: config.categories,
        assetEntities: config.entities,
        activeAssetCategoryId: config.activeCategoryId,
      }
    case 'assetCategory':
      return {
        ...shared,
        assetCategory: config.category,
      }
    case 'storyboard':
      return {
        ...shared,
        storyboard: config.storyboard,
        storyboardVideoTarget: config.videoTarget,
      }
    default:
      return {
        ...shared,
        prompt: config.prompt,
        ratio: config.ratio,
        styleLabel: config.styleLabel,
        mediaUrl: config.mediaUrl,
        thumbUrl: config.thumbUrl,
      }
  }
}

function normalizeSourcePort(raw?: string | null): WorkflowSourcePort {
  return raw === 'context' ? 'context' : 'out'
}

function normalizeTargetPort(raw?: string | null): WorkflowTargetPort {
  if (raw === 'firstFrame' || raw === 'lastFrame' || raw === 'audio') return raw
  return 'ref'
}

/** 运行时画布文档 → 可入库 Workflow JSON 对象 */
export function serializeWorkflow(doc: CanvasDocument): WorkflowDocument {
  const nodes: WorkflowNode[] = doc.nodes.map((n) => {
    const size =
      n.data.width != null && n.data.height != null
        ? { width: n.data.width, height: n.data.height }
        : defaultSizeFor(n.type)
    return {
      id: n.id,
      type: n.type,
      position: { x: n.position.x, y: n.position.y },
      size,
      config: dataToConfig(n.type, n.data),
    }
  })

  const edges: WorkflowEdge[] = doc.edges.map((e) => ({
    id: e.id,
    source: e.source,
    sourcePort: normalizeSourcePort(e.sourceHandle),
    target: e.target,
    targetPort: normalizeTargetPort(e.targetHandle),
  }))

  return {
    schemaVersion: WORKFLOW_SCHEMA_VERSION,
    id: doc.id,
    title: doc.title ?? '',
    updatedAt: doc.updatedAt || new Date().toISOString(),
    viewport: doc.viewport ?? { x: 0, y: 0, zoom: 0.5 },
    aspectRatio: doc.aspectRatio ?? '9:16',
    styleLabel: doc.styleLabel,
    nodes,
    edges,
  }
}

export function serializeWorkflowJson(doc: CanvasDocument, pretty = false): string {
  return JSON.stringify(serializeWorkflow(doc), null, pretty ? 2 : undefined)
}

function migrateLegacyFlatNode(raw: Record<string, unknown>): WorkflowNode | null {
  const id = asString(raw.id)
  const type = asString(raw.type) as CanvasNodeKind
  if (!id || !type) return null
  const position = isRecord(raw.position)
    ? { x: asNumber(raw.position.x, 0), y: asNumber(raw.position.y, 0) }
    : { x: 0, y: 0 }
  const data = (isRecord(raw.data) ? raw.data : {}) as unknown as CanvasNodeData
  const size =
    data.width != null && data.height != null
      ? { width: Number(data.width), height: Number(data.height) }
      : defaultSizeFor(type)
  return {
    id,
    type,
    position,
    size,
    config: dataToConfig(type, {
      ...createEmptyNodeData(type, asString(data.title, type)),
      ...data,
    }),
  }
}

function migrateLegacyEdge(raw: Record<string, unknown>): WorkflowEdge | null {
  const id = asString(raw.id)
  const source = asString(raw.source)
  const target = asString(raw.target)
  if (!id || !source || !target) return null
  return {
    id,
    source,
    sourcePort: normalizeSourcePort(asString(raw.sourceHandle, asString(raw.sourcePort, 'out'))),
    target,
    targetPort: normalizeTargetPort(asString(raw.targetHandle, asString(raw.targetPort, 'ref'))),
  }
}

/** 任意旧/新 JSON → 当前 WorkflowDocument */
export function migrateToWorkflow(raw: unknown): WorkflowDocument {
  if (!isRecord(raw)) {
    throw new Error('Invalid workflow: not an object')
  }

  const schemaVersion = asNumber(raw.schemaVersion, 0)
  const id = asString(raw.id, `canvas-${Date.now().toString(36)}`)
  const title = asString(raw.title)
  const updatedAt = asString(raw.updatedAt, new Date().toISOString())
  const viewport = isRecord(raw.viewport)
    ? {
        x: asNumber(raw.viewport.x, 0),
        y: asNumber(raw.viewport.y, 0),
        zoom: asNumber(raw.viewport.zoom, 0.5),
      }
    : { x: 0, y: 0, zoom: 0.5 }
  const aspectRatio = asString(raw.aspectRatio, '9:16')
  const styleLabel = asString(raw.styleLabel) || undefined

  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : []
  const rawEdges = Array.isArray(raw.edges) ? raw.edges : []

  const nodes: WorkflowNode[] = []
  for (const item of rawNodes) {
    if (!isRecord(item)) continue
    // v1+：已有 config
    if (isRecord(item.config) && typeof item.config.kind === 'string') {
      const type = asString(item.type) as CanvasNodeKind
      const nodeId = asString(item.id)
      if (!type || !nodeId) continue
      const position = isRecord(item.position)
        ? { x: asNumber(item.position.x, 0), y: asNumber(item.position.y, 0) }
        : { x: 0, y: 0 }
      const size = isRecord(item.size)
        ? {
            width: asNumber(item.size.width, defaultSizeFor(type).width),
            height: asNumber(item.size.height, defaultSizeFor(type).height),
          }
        : defaultSizeFor(type)
      nodes.push({
        id: nodeId,
        type,
        position,
        size,
        config: normalizeNodeConfig(type, item.config),
      })
      continue
    }
    // legacy flat data
    const legacy = migrateLegacyFlatNode(item)
    if (legacy) nodes.push(legacy)
  }

  const edges: WorkflowEdge[] = []
  for (const item of rawEdges) {
    if (!isRecord(item)) continue
    if (typeof item.sourcePort === 'string' || typeof item.targetPort === 'string') {
      const id = asString(item.id)
      const source = asString(item.source)
      const target = asString(item.target)
      if (!id || !source || !target) continue
      edges.push({
        id,
        source,
        sourcePort: normalizeSourcePort(asString(item.sourcePort, 'out')),
        target,
        targetPort: normalizeTargetPort(asString(item.targetPort, 'ref')),
      })
      continue
    }
    const legacy = migrateLegacyEdge(item)
    if (legacy) edges.push(legacy)
  }

  void schemaVersion // 预留：未来按版本分支迁移

  return {
    schemaVersion: WORKFLOW_SCHEMA_VERSION,
    id,
    title,
    updatedAt,
    viewport,
    aspectRatio,
    styleLabel,
    nodes,
    edges,
  }
}

/** Workflow → 运行时画布文档（供 Vue Flow / 现有组件） */
export function workflowToCanvasDocument(wf: WorkflowDocument): CanvasDocument {
  const nodes: CanvasFlowNode[] = wf.nodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: { ...n.position },
    data: configToData(n.type, n.config, n.size),
  }))

  const edges: CanvasFlowEdge[] = wf.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourcePort,
    targetHandle: e.targetPort as CanvasTargetHandle,
  }))

  return {
    id: wf.id,
    title: wf.title,
    updatedAt: wf.updatedAt,
    viewport: { ...wf.viewport },
    aspectRatio: wf.aspectRatio ?? '9:16',
    styleLabel: wf.styleLabel,
    nodes,
    edges,
  }
}

/** 解析任意 JSON（含旧版）→ 运行时画布文档 */
export function deserializeWorkflow(raw: unknown): CanvasDocument {
  return workflowToCanvasDocument(migrateToWorkflow(raw))
}

export function deserializeWorkflowJson(json: string): CanvasDocument {
  return deserializeWorkflow(JSON.parse(json) as unknown)
}

/** 忽略 updatedAt 的规范化快照，用于往返断言 */
export function workflowSnapshot(wf: WorkflowDocument): unknown {
  const { updatedAt: _u, ...rest } = wf
  return {
    ...rest,
    schemaVersion: WORKFLOW_SCHEMA_VERSION,
    nodes: [...wf.nodes]
      .map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position,
        size: n.size,
        config: n.config,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    edges: [...wf.edges]
      .map((e) => ({
        id: e.id,
        source: e.source,
        sourcePort: e.sourcePort,
        target: e.target,
        targetPort: e.targetPort,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  }
}
