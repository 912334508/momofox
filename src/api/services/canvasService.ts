import type { CanvasDocument, CanvasNodeKind } from '@/types/canvas'
import { createEmptyNodeData } from '@/types/canvas'
import { apiRequest } from '@/api/client'

const STORAGE_KEY = 'filmflow-canvas-doc'

function demoDocument(): CanvasDocument {
  const textId = 'text-demo-1'
  const imgA = 'image-demo-1'
  const imgB = 'image-demo-2'
  const videoId = 'video-demo-1'
  return {
    id: 'canvas-demo',
    title: 'Creative Canvas',
    updatedAt: new Date().toISOString(),
    viewport: { x: 0, y: 0, zoom: 0.85 },
    nodes: [
      {
        id: textId,
        type: 'text',
        position: { x: 40, y: 80 },
        data: {
          ...createEmptyNodeData('text', '剧本'),
          bodyText:
            '雨夜巷口。女主撑伞转身，霓虹倒映在积水里。镜头缓缓推进。',
          prompt: '写一段赛博朋克雨夜开场',
          status: 'ready',
        },
      },
      {
        id: imgA,
        type: 'image',
        position: { x: 380, y: 40 },
        data: {
          ...createEmptyNodeData('image', '图片生成'),
          prompt: '古风庭院，女子立于廊下',
          status: 'ready',
          thumbUrl:
            'https://images.unsplash.com/photo-1545569341-9eb8b30979d9?auto=format&fit=crop&w=480&q=80',
          mediaUrl:
            'https://images.unsplash.com/photo-1545569341-9eb8b30979d9?auto=format&fit=crop&w=960&q=80',
        },
      },
      {
        id: imgB,
        type: 'image',
        position: { x: 380, y: 320 },
        data: {
          ...createEmptyNodeData('image', '图片生成'),
          prompt: '同角色侧脸特写，柔光',
          status: 'ready',
          thumbUrl:
            'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=480&q=80',
          mediaUrl:
            'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=960&q=80',
        },
      },
      {
        id: videoId,
        type: 'video',
        position: { x: 760, y: 160 },
        data: {
          ...createEmptyNodeData('video', 'Video'),
          prompt: '从首帧过渡到尾帧，轻柔运镜',
          status: 'idle',
          ratio: '16:9',
          duration: 5,
        },
      },
    ],
    edges: [
      {
        id: 'e-text-imgA',
        source: textId,
        target: imgA,
        sourceHandle: 'out',
        targetHandle: 'ref',
      },
      {
        id: 'e-imgA-video-first',
        source: imgA,
        target: videoId,
        sourceHandle: 'out',
        targetHandle: 'firstFrame',
      },
      {
        id: 'e-imgB-video-last',
        source: imgB,
        target: videoId,
        sourceHandle: 'out',
        targetHandle: 'lastFrame',
      },
    ],
  }
}

export interface CanvasGenerateInput {
  kind: CanvasNodeKind
  prompt: string
  model: string
  ratio?: string
  duration?: number
  refs: Array<{ handle: string; mediaUrl?: string; title?: string }>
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
          if (parsed?.nodes?.length) return parsed
        }
      } catch {
        localStorage.removeItem(STORAGE_KEY)
      }
      const doc = demoDocument()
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
      return {
        bodyText:
          input.prompt.trim() ||
          '（AI）夜色渐浓，角色推开木门，风铃轻响——故事从这里开始。',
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
    // image
    const seed = encodeURIComponent(input.prompt.slice(0, 24) || 'filmflow')
    const url = `https://picsum.photos/seed/${seed}/960/960`
    return { mediaUrl: url, thumbUrl: url }
  },
}
