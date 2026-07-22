/** 侧边栏导航项 */
export interface NavItem {
  id: PanelId
  icon: string
  label: string
  title: string
}

/** 主内容面板 ID */
export type PanelId =
  | 'create'
  | 'examples'
  | 'community'
  | 'chat'
  | 'pricing'
  | 'profile'

/** 创作工作台面板 ID（开始创作后，独立标签页） */
export type StudioPanelId = 'projects' | 'assets'

/** 主题模式 */
export type ThemeMode = 'light' | 'dark'

/** 示例作品 */
export interface ExampleItem {
  title: string
  author: string
  clicks: number
  updatedAt: string
  img: string
  tags: string[]
}

/** 资产文件夹 */
export interface AssetFolder {
  id: string
  label: string
  icon: string
}

/** 资产条目 */
export interface AssetItem {
  id: string
  name: string
  img: string | null
  tags: string[]
  locked: boolean
}

/** 社区作品 */
export interface CommunityItem {
  user: string
  avatar: string
  img: string
  title: string
  likes: number
  updatedAt: string
  tags: string[]
  type: 'video' | 'image'
}

/** 定价方案 */
export interface PricingPlan {
  id: string
  name: string
  price: number
  featured?: boolean
  badge?: string
  features: string[]
  buttonText: string
}

/** 用户资料 */
export interface UserProfile {
  name: string
  id: string
  avatar: string
  badge: string
  usage: {
    used: number
    total: number
    renderedVideos: number
    totalMinutes: number
    remainingExports: string
  }
}

/** 创作首页卡片 */
export interface CreateCard {
  id: string
  variant: 'start' | 'free' | 'canvas' | 'space'
  badge: { dot: string; text: string }
  title: string
  description: string
  images?: string[]
  projects?: { name: string; active: boolean }[]
  activeCount?: number
}

/** 聊天/交流群信息 */
export interface ChatInfo {
  title: string
  description: string
  qrCodeUrl: string
  hint: string
}

/** 项目状态 */
export type ProjectStatus = 'active' | 'draft' | 'done' | 'archived'

/** 创作模式 */
export type ProjectMode = 'pipeline' | 'free'

/** Agent 阶段（项目库进度） */
export type ProjectStage = 'script' | 'assets' | 'storyboard' | 'produce' | 'export'

/** 项目制作工作流节点（当前主链路） */
export type WorkflowStageId = 'script' | 'assets' | 'storyboard'

/** 竞品常见延伸模块（框架预留） */
export type WorkflowExtraId = 'voice' | 'timeline' | 'export'

/** 剧集目录节点 */
export type ProjectNodeType = 'episode' | 'folder'

export interface ProjectTreeNode {
  id: string
  name: string
  type: ProjectNodeType
  parentId: string | null
  order: number
  /** 该集当前所处工作流阶段 */
  stage?: WorkflowStageId
  statusLabel?: string
}

/** 项目详情 / 制作工作台 */
export interface ProjectWorkspace {
  project: ProjectItem
  nodes: ProjectTreeNode[]
  activeNodeId: string | null
  activeStage: WorkflowStageId
}

/** 剧本来源类型 */
export type ScriptSourceKind = 'novel' | 'screenplay'

/** 剧本场次 */
export interface ScriptScene {
  id: string
  heading: string
  content: string
}

/** 某一集已导入的剧本 */
export interface EpisodeScript {
  episodeId: string
  title: string
  sourceKind: ScriptSourceKind
  fileName: string
  /** 可编辑的全文剧本（展示用） */
  bodyText: string
  rawText: string
  scenes: ScriptScene[]
  importedAt: string
}

/** 剧本资产分类（AI 解析） */
export type EpisodeAssetCategory = 'character' | 'scene' | 'prop' | 'material'

/** 单条剧本资产（角色 / 场景 / 道具 / 参考主体） */
export interface EpisodeAssetItem {
  id: string
  name: string
  category: EpisodeAssetCategory
  /** 封面图；null 表示待生成 */
  cover: string | null
  /** 角标，如「主角」 */
  badge?: string
  /** 已有形象/设定图数量 */
  lookCount: number
  /** 待补充数量 */
  pendingCount: number
  /** 参考主体媒体类型（仅 material） */
  mediaType?: 'image' | 'video' | 'audio'
  /** 预览原片地址（视频/音频） */
  src?: string | null
}

/** 资产生成任务（工具栏） */
export type AssetGenTaskId =
  | 'three_view'
  | 'closeup'
  | 'expr_grid'
  | 'panorama'
  | 'upscale'
  | 'crop'
  | 'rotate'

/** 风格选项（含自定义） */
export interface AssetStyleOption {
  id: string
  label: string
  /** 简短说明 */
  desc?: string
  /** 预览图；自定义风格可为空 */
  cover?: string | null
  /** 选中后改为文字描述自定义风格 */
  custom?: boolean
}

export interface AssetModelOption {
  id: string
  label: string
}

export interface AssetRatioOption {
  id: string
  label: string
}

/** 资产编辑弹窗 — AI 预填详情 */
export interface AssetEditorDetail {
  assetId: string
  lookTitle: string
  episodeLabel: string
  prompt: string
  styleId: string
  modelId: string
  ratioId: string
}

/** 某一集由 AI 从剧本解析出的资产包 */
export interface EpisodeAssetPack {
  episodeId: string
  title: string
  characters: EpisodeAssetItem[]
  scenes: EpisodeAssetItem[]
  props: EpisodeAssetItem[]
  materials: EpisodeAssetItem[]
  parsedAt: string
}

/** 分镜正文片段（纯文本 / 内联资产标签） */
export type StoryboardContentPart =
  | { type: 'text'; text: string }
  | { type: 'asset'; label: string; thumb?: string | null }

/** 单个分镜镜头 */
export interface StoryboardShot {
  id: string
  label: string
  duration: number
  camera?: string
  content: StoryboardContentPart[]
}

/** 片段引用的资产缩略图 */
export interface StoryboardAssetRef {
  id: string
  name: string
  thumb: string | null
  kind: 'scene' | 'character' | 'prop' | 'other'
  /** 来源：本集资产引用 / 上传参考；底部条统一展示 */
  role?: 'asset' | 'reference'
  /** 媒体类型，默认 image */
  mediaType?: 'image' | 'video' | 'audio'
  /** 点击放大预览地址（视频建议填写） */
  src?: string | null
}

/** 分镜列表中的一个片段 */
export interface StoryboardSegment {
  id: string
  index: number
  duration: number
  thumb: string | null
  title: string
  sceneLabel: string
  sceneThumb?: string | null
  assets: StoryboardAssetRef[]
  shots: StoryboardShot[]
  /** 当前片段已生成的视频地址 */
  videoUrl?: string | null
}

/** 画面比例 */
export type ProjectAspectRatio = '16:9' | '9:16' | '1:1' | '4:3' | '3:4'

/** 项目视觉风格 */
export interface ProjectStyleOption {
  id: string
  label: string
  desc: string
  cover: string
}

/** 项目库条目 */
export interface ProjectItem {
  id: string
  name: string
  cover: string | null
  mode: ProjectMode
  status: ProjectStatus
  stage: ProjectStage
  stageLabel: string
  stageIndex: number
  progress: number
  styleId?: string
  styleLabel?: string
  aspectRatio?: ProjectAspectRatio
  note?: string
  summary?: string
  tags?: string[]
  pinned?: boolean
  updatedAt: string
  createdAt: string
}

/** 排序方式 */
export type ExampleSort = 'latest' | 'clicks'
export type CommunitySort = 'latest' | 'hot'
export type ProjectSort = 'updated' | 'created' | 'name'

/** 自由创作 — 能力模式 */
export type FreeCreateMode = 'chat' | 'video' | 'image' | 'vision'

/** 自由创作 — 附件类型 */
export type FreeChatAttachmentKind = 'image' | 'video' | 'audio' | 'file'

/** 自由创作 — 消息附件（图 / 视频 / 音乐 / 文件引用） */
export interface FreeChatAttachment {
  id: string
  kind: FreeChatAttachmentKind
  name: string
  url?: string
  poster?: string
  mime?: string
  sizeLabel?: string
  durationLabel?: string
}

/** 自由创作 — 单条消息 */
export interface FreeChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  attachments?: FreeChatAttachment[]
  createdAt: number
  status?: 'sending' | 'streaming' | 'done' | 'error'
}

/** 自由创作 — 会话 */
export interface FreeChatSession {
  id: string
  title: string
  mode: FreeCreateMode
  modelId: string
  updatedAt: number
  preview?: string
  messages: FreeChatMessage[]
}

/** 剧本 AI 润色 — 可选模型 */
export interface ScriptPolishModel {
  id: string
  label: string
  badge?: string
  badgeTone?: 'new' | 'rec'
  desc?: string
}

/** 剧本 AI 润色 — 单条消息 */
export interface ScriptPolishMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  /** 可一键写回剧本的润色正文（纯文本） */
  proposal?: string
  createdAt: number
  status?: 'sending' | 'done' | 'error'
}

/** 登录 / 注册模式 */
export type AuthMode = 'login' | 'register'

/** 发送短信验证码请求 */
export interface SendSmsCodePayload {
  phone: string
  mode: AuthMode
}

/** 手机号验证码登录 / 注册请求 */
export interface PhoneAuthPayload {
  phone: string
  code: string
  mode: AuthMode
}

/** 鉴权成功响应 */
export interface AuthSession {
  token: string
  phone: string
  isNewUser: boolean
}
