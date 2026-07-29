/** 自由创作画布 — 独立于 Pipeline 的节点文档模型 */

export type CanvasNodeKind =
  | 'character'
  | 'scene'
  | 'director3d'
  | 'text'
  | 'image'
  | 'video'
  | 'audio'

export type CanvasGenStatus = 'idle' | 'running' | 'ready' | 'error'

export type CanvasTargetHandle = 'ref' | 'firstFrame' | 'lastFrame' | 'audio'

/** 文本节点块级样式 — 后续可扩展列表/引用等 */
export type CanvasTextStyle = 'paragraph' | 'h1' | 'h2' | 'h3'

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
  /** 文本节点块级样式 */
  textStyle?: CanvasTextStyle
  /** 文本模块窗口底色（hex，如 #1a1d26）；缺省用主题默认 */
  cardColor?: string
  /** 模块自定义宽高（px）；缺省用各组件默认尺寸 */
  width?: number
  height?: number
  /** 图片风格标签（操作台展示用） */
  styleLabel?: string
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

/** 生成/展示用的上游引用参数（由边实时推导，不单独持久化） */
export interface CanvasIncomingRef {
  edgeId: string
  sourceId: string
  kind: CanvasNodeKind
  handle: CanvasTargetHandle
  title: string
  mediaUrl?: string
  bodyText?: string
  prompt?: string
}

/** 文本节点允许作为参数接入的上游类型（已由 registry.refMenu 取代，保留兼容） */
export const TEXT_PARAM_SOURCE_KINDS: readonly CanvasNodeKind[] = ['text', 'image'] as const

export function isTextParamSourceKind(kind: CanvasNodeKind): boolean {
  return (TEXT_PARAM_SOURCE_KINDS as readonly string[]).includes(kind)
}

export interface CanvasDocument {
  id: string
  title: string
  updatedAt: string
  viewport: { x: number; y: number; zoom: number }
  /** 画布全局画幅，如 9:16 */
  aspectRatio?: string
  nodes: CanvasFlowNode[]
  edges: CanvasFlowEdge[]
}

/**
 * 运行时节点 data 为扁平视图，便于现有 Vue 组件读写。
 * 持久化时由 serializeWorkflow 拆成按 type 的 config；反序列化再展平回来。
 * 见 src/canvas/workflow/
 */

export interface CanvasModelOption {
  id: string
  label: string
}

export const CANVAS_DEFAULT_MODELS: Record<CanvasNodeKind, CanvasModelOption[]> = {
  character: [{ id: 'char_default', label: 'PicCut AI Character' }],
  scene: [{ id: 'anycook_scene', label: '小云雀 AnyCook' }],
  director3d: [{ id: 'director3d_default', label: '3D Director' }],
  text: [
    { id: 'filmflow_agent', label: 'PicCut AI Agent' },
    { id: 'gemini_flash', label: 'Gemini Flash' },
  ],
  image: [
    { id: 'seedream', label: 'Seedream 5.0 Pro' },
    { id: 'anycook', label: 'AnyCook' },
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

export const CANVAS_ASPECT_RATIOS = ['9:16', '16:9', '1:1', '4:3'] as const

/** 各类型节点默认宽高（px）— 新建时写入 data，缩放也以此为回退 */
export const CANVAS_NODE_DEFAULT_SIZE: Record<
  CanvasNodeKind,
  { width: number; height: number }
> = {
  text: { width: 420, height: 300 },
  image: { width: 360, height: 360 },
  video: { width: 320, height: 260 },
  audio: { width: 300, height: 220 },
  character: { width: 300, height: 260 },
  scene: { width: 300, height: 260 },
  director3d: { width: 300, height: 260 },
}

export function defaultSizeFor(kind: CanvasNodeKind): { width: number; height: number } {
  return CANVAS_NODE_DEFAULT_SIZE[kind]
}

export function defaultModelFor(kind: CanvasNodeKind): string {
  return CANVAS_DEFAULT_MODELS[kind][0]?.id ?? 'default'
}

export function createEmptyNodeData(kind: CanvasNodeKind, title: string): CanvasNodeData {
  const size = defaultSizeFor(kind)
  return {
    title,
    prompt: '',
    model: defaultModelFor(kind),
    status: 'idle',
    ratio:
      kind === 'video' || kind === 'image'
        ? '16:9'
        : kind === 'character'
          ? '9:16'
          : kind === 'scene'
            ? '16:9'
          : undefined,
    duration: kind === 'video' ? 5 : undefined,
    bodyText: kind === 'text' ? '' : undefined,
    textStyle: kind === 'text' ? 'paragraph' : undefined,
    width: size.width,
    height: size.height,
  }
}
