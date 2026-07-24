import type { CanvasDocument, CanvasNodeKind } from '@/types/canvas'
import { apiRequest } from '@/api/client'

const STORAGE_KEY = 'filmflow-canvas-doc-v3'

function stripHtml(raw: string) {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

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

export interface CanvasGenerateInput {
  kind: CanvasNodeKind
  prompt: string
  model: string
  ratio?: string
  duration?: number
  refs: Array<{
    handle: string
    sourceId?: string
    kind?: CanvasNodeKind
    mediaUrl?: string
    title?: string
    bodyText?: string
    prompt?: string
  }>
}

export interface CanvasGenerateResult {
  mediaUrl?: string
  thumbUrl?: string
  bodyText?: string
}

/** 画布文档服务 — mock 优先，预留真实 API */
export const canvasService = {
  async getOrCreate(_id?: string): Promise<CanvasDocument> {
    if (!import.meta.env.VITE_API_BASE_URL) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw) as CanvasDocument
          // 允许空节点列表（用户删光后仍应保留空画布）
          if (parsed && Array.isArray(parsed.nodes)) {
            return {
              ...parsed,
              viewport: parsed.viewport ?? { x: 0, y: 0, zoom: 1 },
              aspectRatio: parsed.aspectRatio ?? '9:16',
              edges: Array.isArray(parsed.edges) ? parsed.edges : [],
            }
          }
        }
      } catch {
        localStorage.removeItem(STORAGE_KEY)
      }
      const doc = emptyDocument()
      localStorage.setItem(STORAGE_KEY, JSON.stringify(doc))
      return doc
    }
    return apiRequest<CanvasDocument>('/canvas/documents/current')
  },

  async save(doc: CanvasDocument): Promise<void> {
    if (!import.meta.env.VITE_API_BASE_URL) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(doc))
      return
    }
    await apiRequest('/canvas/documents', { method: 'PUT', body: JSON.stringify(doc) })
  },

  async mockGenerate(input: CanvasGenerateInput): Promise<CanvasGenerateResult> {
    if (import.meta.env.VITE_API_BASE_URL) {
      return apiRequest<CanvasGenerateResult>('/canvas/generate', {
        method: 'POST',
        body: JSON.stringify(input),
      })
    }
    await new Promise((r) => setTimeout(r, 900))
    if (input.kind === 'text') {
      const textRefs = input.refs.filter((r) => r.kind === 'text' && (r.bodyText || r.prompt))
      const imageRefs = input.refs.filter((r) => r.kind === 'image' || r.mediaUrl)
      const contextBits: string[] = []
      if (textRefs.length) {
        contextBits.push(
          textRefs
            .map((r, i) => `[文本${i + 1}] ${stripHtml(r.bodyText || r.prompt || '')}`)
            .join('\n'),
        )
      }
      if (imageRefs.length) {
        contextBits.push(`（参考图片 ×${imageRefs.length}）`)
      }
      const base =
        input.prompt.trim() ||
        '（AI）夜色渐浓，角色推开木门，风铃轻响——故事从这里开始。'
      return {
        bodyText: contextBits.length
          ? `${contextBits.join('\n')}\n\n——\n${base}`
          : base,
      }
    }
    if (input.kind === 'audio') {
      return {
        mediaUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
      }
    }
    if (input.kind === 'video') {
      const first = input.refs.find((r) => r.handle === 'firstFrame')?.mediaUrl
      return {
        thumbUrl: first,
        mediaUrl:
          'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      }
    }
    if (
      input.kind === 'character' ||
      input.kind === 'scene' ||
      input.kind === 'director3d'
    ) {
      return { bodyText: input.prompt.trim() || input.kind }
    }
    // image
    const seed = encodeURIComponent(input.prompt.slice(0, 24) || 'filmflow')
    const url = `https://picsum.photos/seed/${seed}/960/960`
    return { mediaUrl: url, thumbUrl: url }
  },
}
