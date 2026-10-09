/** 自由创作画布 — 独立于 Pipeline 的节点文档模型 */
import { randomCanvasTestVideo } from '@/data/mock/canvas-test-videos'

export type CanvasNodeKind =
  | 'character'
  | 'scene'
  | 'director3d'
  | 'text'
  | 'script'
  | 'image'
  | 'prop'
  | 'video'
  | 'audio'
  | 'assetGroup'
  | 'assetCategory'
  | 'storyboard'

export type CanvasScriptAssetStatus = 'idle' | 'running' | 'ready' | 'error'
export type CanvasScriptAssetAction = 'aiDecompose' | 'assetGroup'
export type CanvasScriptSourceKind = 'screenplay' | 'novel'

/** 后台返回的资产分类节点定义；分类内容由接口数据驱动 */
export interface CanvasAssetCategoryNodeDef {
  id: string
  label: string
  icon?: string
  defaultNodeKind: CanvasNodeKind
  /** 分类允许新增的标准节点类型，由后台返回 */
  outputNodeKinds?: CanvasNodeKind[]
}

/** AI 拆解接口返回的单条资产；data 会按节点白名单写入现有节点 */
export interface CanvasAssetGraphItem {
  id: string
  name: string
  nodeKind: CanvasNodeKind
  prompt?: string
  mediaUrl?: string
  thumbUrl?: string
  ratio?: string
  styleLabel?: string
}

export interface CanvasAssetGraphCategory extends CanvasAssetCategoryNodeDef {
  items: CanvasAssetGraphItem[]
}

export interface CanvasAssetGraphResponse {
  jobId: string
  categories: CanvasAssetGraphCategory[]
}

/** 资产组内分类（系统：角色/场景/道具；也可自定义） */
export interface CanvasAssetCategoryDef {
  id: string
  /** 自定义分类显示名；系统分类可空，UI 用 i18n */
  label?: string
  system?: boolean
}

/** 资产实体下的一张形象 / look */
export interface CanvasAssetLookDef {
  id: string
  url?: string
  isCanonical?: boolean
}

/** 资产组内实体（角色/场景/道具/自定义） */
export interface CanvasAssetEntityDef {
  id: string
  name: string
  categoryId: string
  status: 'draft' | 'ready'
  looks: CanvasAssetLookDef[]
  canonicalLookId?: string
}

export function createDefaultAssetCategories(): CanvasAssetCategoryDef[] {
  return [
    { id: 'character', system: true },
    { id: 'scene', system: true },
    { id: 'prop', system: true },
  ]
}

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
  /** 视频分辨率，如 720P */
  resolution?: string
  /** 视频参考模式：full | subject | frames */
  refMode?: string
  /** 可选随机种子 */
  seed?: string
  /** 深度思考（部分文本模型支持） */
  deepThinking?: boolean
  mediaUrl?: string
  thumbUrl?: string
  bodyText?: string
  /** 是否为 720°/等距柱状全景，展开时用球面查看器 */
  isPanorama?: boolean
  /** 文本节点块级样式 */
  textStyle?: CanvasTextStyle
  /** 文本模块窗口底色（hex，如 #1a1d26）；缺省用主题默认 */
  cardColor?: string
  /** 模块自定义宽高（px）；缺省用各组件默认尺寸 */
  width?: number
  height?: number
  /** 图片/视频风格标签（操作台展示用） */
  styleLabel?: string
  /**
   * 由哪项工具/功能生成（如 extractFrame / videoHd）。
   * 节点底部文案走 i18n `canvas.sourceAction.*`
   */
  sourceAction?: string
  /** 节点左下角备注，双击编辑 */
  note?: string
  /** 视频截取起点（秒），供服务端剪辑 */
  clipStart?: number
  /** 视频截取终点（秒） */
  clipEnd?: number
  errorMessage?: string
  /** 资产组：分类列表 */
  assetCategories?: CanvasAssetCategoryDef[]
  /** 资产组：实体列表 */
  assetEntities?: CanvasAssetEntityDef[]
  /** 资产组：当前激活分类 id */
  activeAssetCategoryId?: string
  /** 剧本 AI 资产拆解状态 */
  scriptAssetStatus?: CanvasScriptAssetStatus
  /** 剧本导入来源：标准剧本或小说/原文 */
  scriptSourceKind?: CanvasScriptSourceKind
  /** 剧本导入文件名，仅用于界面反馈 */
  scriptSourceFileName?: string
  /** 小说/原文导入时的目标集数 */
  scriptEpisodeCount?: number
  /** 资产分类节点的后台定义 */
  assetCategory?: CanvasAssetCategoryNodeDef
  /** 分镜节点：剧集 → 场次 → 镜头 */
  storyboard?: CanvasStoryboardPayload
  /** 当前准备按场次或镜头生成视频的目标 */
  storyboardVideoTarget?: CanvasStoryboardVideoTarget
  /** 由哪一条分镜生成的视频节点 */
  storyboardShotId?: string
}

/** 分镜镜头里的 @ 引用 */
export interface CanvasStoryboardMention {
  id: string
  name: string
  kind?: string
}

/** 场次关联资产（生成视频时可作参考） */
export interface CanvasStoryboardAsset {
  id: string
  name: string
  thumb?: string | null
  kind?: string
  role?: string
  mediaType?: string
}

/** 一个镜头。id 稳定，之后按镜头生成视频时用 id 而不是编号 */
export interface CanvasStoryboardShot {
  id: string
  /** 镜头编号，如 1-1 */
  label: string
  /** 可编辑标题；空则界面用 label */
  title: string
  durationSec: number
  camera: string
  prompt: string
  mentions: CanvasStoryboardMention[]
  /** 按该镜头生成的视频 */
  videoUrl: string | null
}

/** 一场戏 */
export interface CanvasStoryboardSegment {
  id: string
  index: number
  title: string
  sceneLabel: string
  durationSec: number
  /** 按该场次生成的视频 */
  videoUrl: string | null
  assets: CanvasStoryboardAsset[]
  shots: CanvasStoryboardShot[]
}

export interface CanvasStoryboardEpisode {
  episodeNo: number
  name: string
  segments: CanvasStoryboardSegment[]
}

export interface CanvasStoryboardPayload {
  projectName: string
  episodes: CanvasStoryboardEpisode[]
  revision?: number
  updatedAt?: string
}

export interface CanvasStoryboardVideoTarget {
  scope: 'scene' | 'shot'
  segmentId: string
  shotId?: string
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

/**
 * 结构/组织类节点：画布上可连边，但不能作为 @ 引用参数参与生成。
 * 例如「资产分类」只是分组枢纽，下游资产本身才是可用参考。
 */
export const CANVAS_STRUCTURAL_NODE_KINDS: readonly CanvasNodeKind[] = [
  'assetCategory',
  'assetGroup',
  'storyboard',
] as const

export function isCanvasStructuralNodeKind(kind: CanvasNodeKind): boolean {
  return (CANVAS_STRUCTURAL_NODE_KINDS as readonly string[]).includes(kind)
}

/** 是否可作为编辑栏 / 生成的上游引用参数 */
export function isCanvasRefParamKind(kind: CanvasNodeKind): boolean {
  return !isCanvasStructuralNodeKind(kind)
}

/** 文本节点允许作为参数接入的上游类型（已由 registry.refMenu 取代，保留兼容） */
export const TEXT_PARAM_SOURCE_KINDS: readonly CanvasNodeKind[] = ['text', 'image', 'script'] as const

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
  /** 画布全局风格预设 id，如 cyberpunk / custom */
  styleLabel?: string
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
  /** i18n：canvas.models.descs.{descKey} */
  descKey?: string
  vip?: boolean
  /** 是否支持深度思考开关 */
  supportsThinking?: boolean
}

export const CANVAS_DEFAULT_MODELS: Record<CanvasNodeKind, CanvasModelOption[]> = {
  character: [
    { id: 'char_default', label: 'PicCut AI Character', descKey: 'pro', vip: true },
    { id: 'seedream', label: 'Seedream 5.0 Pro', descKey: 'pro', vip: true },
    { id: 'anycook', label: 'AnyCook', descKey: 'fast' },
  ],
  scene: [{ id: 'anycook_scene', label: '小云雀 AnyCook', descKey: 'default' }],
  director3d: [{ id: 'director3d_default', label: '3D Director', descKey: 'default' }],
  text: [
    {
      id: 'filmflow_agent',
      label: 'PicCut AI Agent',
      descKey: 'agent',
      vip: true,
      supportsThinking: true,
    },
    {
      id: 'claude_sonnet',
      label: 'Claude Sonnet',
      descKey: 'pro',
      vip: true,
      supportsThinking: true,
    },
    {
      id: 'deepseek_r1',
      label: 'DeepSeek R1',
      descKey: 'think',
      supportsThinking: true,
    },
    {
      id: 'gemini_flash',
      label: 'Gemini Flash',
      descKey: 'fast',
      supportsThinking: false,
    },
  ],
  script: [
    {
      id: 'filmflow_agent',
      label: 'PicCut AI Agent',
      descKey: 'agent',
      vip: true,
      supportsThinking: true,
    },
    {
      id: 'claude_sonnet',
      label: 'Claude Sonnet',
      descKey: 'pro',
      vip: true,
      supportsThinking: true,
    },
    {
      id: 'deepseek_r1',
      label: 'DeepSeek R1',
      descKey: 'think',
      supportsThinking: true,
    },
    {
      id: 'gemini_flash',
      label: 'Gemini Flash',
      descKey: 'fast',
      supportsThinking: false,
    },
  ],
  image: [
    { id: 'seedream', label: 'Seedream 5.0 Pro', descKey: 'pro', vip: true },
    { id: 'anycook', label: 'AnyCook', descKey: 'fast' },
  ],
  prop: [
    { id: 'seedream', label: 'Seedream 5.0 Pro', descKey: 'pro', vip: true },
    { id: 'anycook', label: 'AnyCook', descKey: 'fast' },
  ],
  video: [
    { id: 'seedance_2_fast', label: '2.0 Fast VIP', descKey: 'fast', vip: true },
    { id: 'seedance_2', label: '2.0 VIP', descKey: 'pro', vip: true },
    { id: 'seedance_2_mini', label: '2.0 Mini', descKey: 'lite' },
  ],
  audio: [
    {
      id: 'mureka',
      label: 'Mureka',
      descKey: 'audioPro',
      vip: true,
    },
    {
      id: 'music_gen',
      label: 'Music Gen',
      descKey: 'audioFast',
    },
    {
      id: 'suno_v4',
      label: 'Suno v4',
      descKey: 'audioSong',
      vip: true,
    },
  ],
  assetGroup: [{ id: 'asset_group_default', label: 'Asset Group' }],
  assetCategory: [{ id: 'asset_category_default', label: 'Asset Category' }],
  storyboard: [{ id: 'storyboard_default', label: 'Storyboard' }],
}

export const CANVAS_ASPECT_RATIOS = ['9:16', '16:9', '21:9', '3:4', '4:3', '1:1'] as const

export type CanvasAspectRatio = (typeof CANVAS_ASPECT_RATIOS)[number]

/** 顶栏 / 控制台画幅选项（含预览图标形状） */
export const CANVAS_ASPECT_OPTIONS = [
  { id: '9:16', icon: 'portrait', labelKey: 'portrait' },
  { id: '16:9', icon: 'landscape', labelKey: 'landscape' },
  { id: '21:9', icon: 'cinema', labelKey: 'cinema' },
  { id: '3:4', icon: 'softPortrait', labelKey: 'softPortrait' },
  { id: '4:3', icon: 'classic', labelKey: 'classic' },
  { id: '1:1', icon: 'square', labelKey: 'square' },
] as const

/** 风格库分类与预设（顶栏 / 视频控制台共用） */
export const CANVAS_STYLE_CATS = ['all', 'live', '2d', '3d'] as const
export type CanvasStyleCat = (typeof CANVAS_STYLE_CATS)[number]

export const CANVAS_STYLE_PRESETS = [
  { id: 'cyberpunk', cat: '2d' as const, tone: 'cyber' },
  { id: 'retroAtompunk', cat: '3d' as const, tone: 'desert' },
  { id: 'palaceIntrigue', cat: 'live' as const, tone: 'palace' },
  { id: 'domesticSuspense', cat: 'live' as const, tone: 'noir' },
  { id: 'ancientIdol', cat: 'live' as const, tone: 'blossom' },
  { id: 'japaneseYouth', cat: 'live' as const, tone: 'film' },
  { id: 'koreanDrama', cat: 'live' as const, tone: 'soft' },
  { id: 'wuxia', cat: 'live' as const, tone: 'mountain' },
  { id: 'ninetiesMovie', cat: 'live' as const, tone: 'retro' },
  { id: 'retroHollywood', cat: 'live' as const, tone: 'night' },
  { id: 'neonCyber', cat: '2d' as const, tone: 'neon' },
] as const

/** 各类型节点默认宽高（px）— 新建时写入 data，缩放也以此为回退 */
export const CANVAS_NODE_DEFAULT_SIZE: Record<
  CanvasNodeKind,
  { width: number; height: number }
> = {
  text: { width: 420, height: 300 },
  script: { width: 420, height: 300 },
  image: { width: 360, height: 360 },
  prop: { width: 360, height: 360 },
  video: { width: 320, height: 260 },
  audio: { width: 300, height: 220 },
  character: { width: 300, height: 260 },
  scene: { width: 300, height: 260 },
  director3d: { width: 300, height: 260 },
  assetGroup: { width: 560, height: 480 },
  assetCategory: { width: 220, height: 150 },
  storyboard: { width: 300, height: 360 },
}

export function defaultSizeFor(kind: CanvasNodeKind): { width: number; height: number } {
  return CANVAS_NODE_DEFAULT_SIZE[kind]
}

export function defaultModelFor(kind: CanvasNodeKind): string {
  return CANVAS_DEFAULT_MODELS[kind][0]?.id ?? 'default'
}

export function createEmptyNodeData(kind: CanvasNodeKind, title: string): CanvasNodeData {
  const size = defaultSizeFor(kind)
  /** 新建视频节点自动挂随机测试素材，便于预览与上栏联调 */
  const testVideo = kind === 'video' ? randomCanvasTestVideo() : null
  return {
    title: testVideo && (title === kind || !title) ? testVideo.title : title,
    prompt: '',
    model: defaultModelFor(kind),
    status: testVideo ? 'ready' : 'idle',
    ratio:
      kind === 'video' || kind === 'image' || kind === 'prop'
        ? '16:9'
        : kind === 'character'
          ? '9:16'
          : kind === 'scene'
            ? '16:9'
          : undefined,
    duration: testVideo?.durationSec ?? (kind === 'video' ? 10 : undefined),
    resolution:
      kind === 'video'
        ? '720P'
        : kind === 'character' || kind === 'scene' || kind === 'image' || kind === 'prop'
          ? '2K'
          : undefined,
    refMode: kind === 'video' ? 'full' : undefined,
    deepThinking: kind === 'text' || kind === 'script' ? false : undefined,
    styleLabel:
      kind === 'video'
        ? 'cyberpunk'
        : kind === 'character'
          ? 'tezuka'
          : kind === 'scene' || kind === 'image' || kind === 'prop'
            ? 'cinematicLive'
            : undefined,
    mediaUrl: testVideo?.url,
    thumbUrl: testVideo?.poster,
    bodyText: kind === 'text' || kind === 'script' ? '' : undefined,
    textStyle: kind === 'text' || kind === 'script' ? 'paragraph' : undefined,
    assetCategories: kind === 'assetGroup' ? createDefaultAssetCategories() : undefined,
    assetEntities: kind === 'assetGroup' ? [] : undefined,
    activeAssetCategoryId: kind === 'assetGroup' ? 'character' : undefined,
    scriptAssetStatus: kind === 'script' ? 'idle' : undefined,
    scriptSourceKind: kind === 'script' ? 'screenplay' : undefined,
    scriptEpisodeCount: kind === 'script' ? 10 : undefined,
    storyboard: kind === 'storyboard' ? { projectName: '', episodes: [] } : undefined,
    width: size.width,
    height: size.height,
  }
}
