import mockScriptAssets from '@/data/mock/canvas-script-assets.json'
import { API_CONFIG, apiRequest, mockDelay } from '@/api/client'
import type {
  CanvasAssetGraphCategory,
  CanvasAssetGraphItem,
  CanvasAssetGraphResponse,
  CanvasNodeKind,
} from '@/types/canvas'

const NODE_KINDS = new Set<CanvasNodeKind>([
  'character',
  'scene',
  'director3d',
  'text',
  'script',
  'image',
  'prop',
  'video',
  'audio',
  'assetGroup',
  'assetCategory',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function nodeKind(value: unknown, fallback: CanvasNodeKind): CanvasNodeKind {
  return typeof value === 'string' && NODE_KINDS.has(value as CanvasNodeKind)
    ? (value as CanvasNodeKind)
    : fallback
}

function normalizeItem(raw: unknown, fallbackKind: CanvasNodeKind): CanvasAssetGraphItem | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string') return null
  return {
    id: raw.id,
    name: raw.name,
    nodeKind: nodeKind(raw.nodeKind, fallbackKind),
    prompt: typeof raw.prompt === 'string' ? raw.prompt : undefined,
    mediaUrl: typeof raw.mediaUrl === 'string' ? raw.mediaUrl : undefined,
    thumbUrl: typeof raw.thumbUrl === 'string' ? raw.thumbUrl : undefined,
    ratio: typeof raw.ratio === 'string' ? raw.ratio : undefined,
    styleLabel: typeof raw.styleLabel === 'string' ? raw.styleLabel : undefined,
  }
}

function normalizeCategory(raw: unknown): CanvasAssetGraphCategory | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.label !== 'string') return null
  const defaultNodeKind = nodeKind(raw.defaultNodeKind, 'image')
  const outputNodeKinds = Array.isArray(raw.outputNodeKinds)
    ? [...new Set(raw.outputNodeKinds.map((kind) => nodeKind(kind, defaultNodeKind)))]
    : [defaultNodeKind]
  const items = Array.isArray(raw.items)
    ? raw.items
        .map((item) => normalizeItem(item, defaultNodeKind))
        .filter((item): item is CanvasAssetGraphItem => !!item)
    : []
  return {
    id: raw.id,
    label: raw.label,
    icon: typeof raw.icon === 'string' ? raw.icon : undefined,
    defaultNodeKind,
    outputNodeKinds,
    items,
  }
}

function normalizeResponse(raw: unknown): CanvasAssetGraphResponse {
  const record = isRecord(raw) ? raw : {}
  const categories = Array.isArray(record.categories)
    ? record.categories
        .map(normalizeCategory)
        .filter((category): category is CanvasAssetGraphCategory => !!category)
    : []
  return {
    jobId:
      typeof record.jobId === 'string'
        ? record.jobId
        : `asset-job-${Date.now().toString(36)}`,
    categories,
  }
}

const mockResponse = normalizeResponse(mockScriptAssets)

export const canvasAssetService = {
  /** 剧本 AI 拆解；切换 API 地址后直接消费后台同结构响应 */
  async decomposeScript(script: string): Promise<CanvasAssetGraphResponse> {
    if (API_CONFIG.useMock) {
      void script
      return mockDelay(structuredClone(mockResponse), 900)
    }
    const response = await apiRequest<unknown>('/canvas/assets/decompose', {
      method: 'POST',
      body: JSON.stringify({ script }),
    })
    return normalizeResponse(response)
  },

  /** 空资产组与 AI 结果共用分类契约，不在 UI 中写死分类 */
  async getCategoryTemplate(): Promise<CanvasAssetGraphResponse> {
    if (API_CONFIG.useMock) {
      const template = structuredClone(mockResponse)
      template.categories = template.categories.map((category) => ({ ...category, items: [] }))
      return mockDelay(template, 80)
    }
    const response = await apiRequest<unknown>('/canvas/assets/categories')
    return normalizeResponse(response)
  },
}
