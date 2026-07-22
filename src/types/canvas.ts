/** 自由创作画布 — 独立于 Pipeline 的节点文档模型 */

export type CanvasNodeKind = 'text' | 'image' | 'video' | 'audio'

export type CanvasGenStatus = 'idle' | 'running' | 'ready' | 'error'

export type CanvasTargetHandle = 'ref' | 'firstFrame' | 'lastFrame' | 'audio'

export interface CanvasNodeData {
  title: string
  prompt: string
  model: string
  status: CanvasGenStatus
  /** 图/视频比例，如 16:9 */
  ratio?: string
  /** 视频时长（秒） */
  duration?: number
  mediaUrl?: string
  thumbUrl?: string
  bodyText?: string
  errorMessage?: string
}

export interface CanvasFlowNode {
  id: string
  type: CanvasNodeKind
  position: { x: number; y: number }
  data: CanvasNodeData
}

export interface CanvasFlowEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string
  targetHandle?: CanvasTargetHandle
}

export interface CanvasDocument {
  id: string
  title: string
  updatedAt: string
  viewport: { x: number; y: number; zoom: number }
  nodes: CanvasFlowNode[]
  edges: CanvasFlowEdge[]
}

export interface CanvasModelOption {
  id: string
  label: string
}

export const CANVAS_DEFAULT_MODELS: Record<CanvasNodeKind, CanvasModelOption[]> = {
  text: [
    { id: 'filmflow_agent', label: 'FilmFlow Agent' },
    { id: 'gemini_flash', label: 'Gemini Flash' },
  ],
  image: [
    { id: 'anycook', label: 'AnyCook' },
    { id: 'seedream', label: 'Seedream 4.0' },
  ],
  video: [
    { id: 'mengbao_2', label: '梦宝 2.0' },
    { id: 'seedance_mini', label: 'Seedance Mini' },
  ],
  audio: [
    { id: 'mureka', label: 'Mureka' },
    { id: 'music_gen', label: 'Music Gen' },
  ],
}

export function defaultModelFor(kind: CanvasNodeKind): string {
  return CANVAS_DEFAULT_MODELS[kind][0]?.id ?? 'default'
}

export function createEmptyNodeData(kind: CanvasNodeKind, title: string): CanvasNodeData {
  return {
    title,
    prompt: '',
    model: defaultModelFor(kind),
    status: 'idle',
    ratio: kind === 'video' ? '16:9' : kind === 'image' ? '1:1' : undefined,
    duration: kind === 'video' ? 5 : undefined,
    bodyText: kind === 'text' ? '' : undefined,
  }
}
