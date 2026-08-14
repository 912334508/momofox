import type { CanvasDocument } from '@/types/canvas'
import { apiRequest } from '@/api/client'
import {
  deserializeWorkflow,
  serializeWorkflow,
  WORKFLOW_SCHEMA_VERSION,
} from '@/canvas/workflow'

const FREE_STORAGE_KEY = 'filmflow-canvas-doc-v3'
const EPISODE_STORAGE_PREFIX = 'filmflow-canvas-ep-v2:'

export type CanvasDocScope =
  | { mode: 'free' }
  | { mode: 'episode'; projectId: string; episodeId: string }

function scopeStorageKey(scope: CanvasDocScope): string {
  if (scope.mode === 'free') return FREE_STORAGE_KEY
  return `${EPISODE_STORAGE_PREFIX}${scope.projectId}:${scope.episodeId}`
}

function emptyDocument(title = ''): CanvasDocument {
  return {
    id: `canvas-${Date.now().toString(36)}`,
    title,
    updatedAt: new Date().toISOString(),
    viewport: { x: 0, y: 0, zoom: 0.5 },
    aspectRatio: '9:16',
    nodes: [],
    edges: [],
  }
}

function resolveScope(idOrScope?: string | CanvasDocScope): CanvasDocScope {
  if (!idOrScope) return { mode: 'free' }
  if (typeof idOrScope === 'string') {
    // 兼容旧调用：无冒号视为自由画布；`projectId:episodeId` 视为剧集画布
    if (idOrScope.includes(':')) {
      const [projectId, episodeId] = idOrScope.split(':')
      if (projectId && episodeId) return { mode: 'episode', projectId, episodeId }
    }
    return { mode: 'free' }
  }
  return idOrScope
}

/** 画布文档服务 — 统一走 Workflow serialize/deserialize；生成走 canvas/engine */
export const canvasService = {
  /** 当前持久化 schema 版本（调试 / 后台对齐用） */
  schemaVersion: WORKFLOW_SCHEMA_VERSION,

  scopeKey(scope: CanvasDocScope): string {
    return scopeStorageKey(scope)
  },

  async getOrCreate(idOrScope?: string | CanvasDocScope): Promise<CanvasDocument> {
    const scope = resolveScope(idOrScope)
    const storageKey = scopeStorageKey(scope)

    if (!import.meta.env.VITE_API_BASE_URL) {
      try {
        const raw = localStorage.getItem(storageKey)
        if (raw) {
          return deserializeWorkflow(JSON.parse(raw) as unknown)
        }
      } catch {
        localStorage.removeItem(storageKey)
      }
      const title = scope.mode === 'episode' ? '' : ''
      const doc = emptyDocument(title)
      if (scope.mode === 'episode') {
        doc.id = `canvas-${scope.projectId}-${scope.episodeId}`
      }
      localStorage.setItem(storageKey, JSON.stringify(serializeWorkflow(doc)))
      return doc
    }

    if (scope.mode === 'episode') {
      const remote = await apiRequest<unknown>(
        `/canvas/documents/projects/${encodeURIComponent(scope.projectId)}/episodes/${encodeURIComponent(scope.episodeId)}`,
      )
      return deserializeWorkflow(remote)
    }
    const remote = await apiRequest<unknown>('/canvas/documents/current')
    return deserializeWorkflow(remote)
  },

  async save(doc: CanvasDocument, scope: CanvasDocScope = { mode: 'free' }): Promise<void> {
    const workflow = serializeWorkflow(doc)
    if (!import.meta.env.VITE_API_BASE_URL) {
      localStorage.setItem(scopeStorageKey(scope), JSON.stringify(workflow))
      return
    }
    if (scope.mode === 'episode') {
      await apiRequest(
        `/canvas/documents/projects/${encodeURIComponent(scope.projectId)}/episodes/${encodeURIComponent(scope.episodeId)}`,
        {
          method: 'PUT',
          body: JSON.stringify(workflow),
        },
      )
      return
    }
    await apiRequest('/canvas/documents', {
      method: 'PUT',
      body: JSON.stringify(workflow),
    })
  },

  /** 导出可入库 / 可分享的 Workflow JSON 字符串 */
  exportJson(doc: CanvasDocument, pretty = true): string {
    return JSON.stringify(serializeWorkflow(doc), null, pretty ? 2 : undefined)
  },

  /** 从 Workflow / 旧版 JSON 导入为运行时画布文档（不自动落盘） */
  importJson(json: string): CanvasDocument {
    return deserializeWorkflow(JSON.parse(json) as unknown)
  },

  /** 移动集时迁移本地画布文档（仅 mock / localStorage） */
  async migrateEpisodeDoc(
    from: { projectId: string; episodeId: string },
    to: { projectId: string; episodeId: string },
  ): Promise<void> {
    if (import.meta.env.VITE_API_BASE_URL) return
    const fromKey = scopeStorageKey({
      mode: 'episode',
      projectId: from.projectId,
      episodeId: from.episodeId,
    })
    const toKey = scopeStorageKey({
      mode: 'episode',
      projectId: to.projectId,
      episodeId: to.episodeId,
    })
    const raw = localStorage.getItem(fromKey)
    if (!raw) return
    localStorage.setItem(toKey, raw)
    localStorage.removeItem(fromKey)
  },
}
