import type { CanvasDocument } from '@/types/canvas'
import { apiRequest } from '@/api/client'
import {
  deserializeWorkflow,
  serializeWorkflow,
  WORKFLOW_SCHEMA_VERSION,
} from '@/canvas/workflow'

const STORAGE_KEY = 'filmflow-canvas-doc-v3'

function emptyDocument(): CanvasDocument {
  return {
    id: `canvas-${Date.now().toString(36)}`,
    title: '',
    updatedAt: new Date().toISOString(),
    viewport: { x: 0, y: 0, zoom: 1 },
    aspectRatio: '9:16',
    nodes: [],
    edges: [],
  }
}

/** 画布文档服务 — 统一走 Workflow serialize/deserialize；生成走 canvas/engine */
export const canvasService = {
  /** 当前持久化 schema 版本（调试 / 后台对齐用） */
  schemaVersion: WORKFLOW_SCHEMA_VERSION,

  async getOrCreate(_id?: string): Promise<CanvasDocument> {
    if (!import.meta.env.VITE_API_BASE_URL) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw) {
          // 旧 flat JSON 与新 Workflow JSON 均经 migrate 进入运行时文档
          return deserializeWorkflow(JSON.parse(raw) as unknown)
        }
      } catch {
        localStorage.removeItem(STORAGE_KEY)
      }
      const doc = emptyDocument()
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeWorkflow(doc)))
      return doc
    }
    const remote = await apiRequest<unknown>('/canvas/documents/current')
    return deserializeWorkflow(remote)
  },

  async save(doc: CanvasDocument): Promise<void> {
    const workflow = serializeWorkflow(doc)
    if (!import.meta.env.VITE_API_BASE_URL) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workflow))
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
}
