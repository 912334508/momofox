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

/** 示例作品媒体 */
export interface ExampleMediaSlide {
  type: 'image' | 'video'
  src: string
  poster?: string
}

/** 示例分类（瀑布流横向 TAB） */
export type ExampleCategory =
  | 'shortDrama'
  | 'ecommerce'
  | 'hot'
  | 'wangzhe'
  | 'canvas'
  | 'film'
  | 'ads'
  | 'anime'
  | 'edu'

/** 示例作品 */
export interface ExampleItem {
  id: string
  title: string
  author: string
  authorAvatar?: string
  verified?: boolean
  hasAiContent?: boolean
  clicks: number
  updatedAt: string
  img: string
  tags: string[]
  /** 瀑布流分类；缺省时归入热门筛选 */
  category?: Exclude<ExampleCategory, 'hot'>
  /** 瀑布流卡片高宽比，缺省按 id 散列 */
  aspectRatio?: string
  /** 主展示区轮播；缺省时使用 img */
  slides?: ExampleMediaSlide[]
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

/** 定价页示例模型（展示「同模型同时长」对照） */
export interface PricingExampleModel {
  id: string
  /** i18n：pricing.exampleModels.{nameKey} */
  nameKey: string
  resolution: string
  /** 模型折扣，如 6 = 6 折；null / ≥10 表示无折扣，界面展示为 - */
  modelDiscount: number | null
  /** 折后成本（元/秒），已含模型折扣 */
  discountedCostPerSecond: number
}

/** 定价方案（一次购买到账，无月/季/年周期） */
export interface PricingPlan {
  id: string
  /** i18n：pricing.plans.{nameKey} */
  nameKey: string
  featured?: boolean
  accent?: 'blue' | 'orange'
  /** 顶部促销条 i18n key */
  promoKey?: string
  /** 档位视频计费折扣：10=不打折 … 5=五折 */
  tierDiscount: number
  /** 该档视频盈利（元/秒） */
  profitPerSecond: number
  price: number
  originalPrice?: number
  /** 折扣展示，如 45 / 76 / 88（限时闪购角标，可选） */
  discountOff?: number
  /** 一次到账积分（不过期） */
  points: number
  estimateImages: number
  estimateVideos: number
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

/** 某日用量（积分） */
export interface DailyUsagePoint {
  day: number
  points: number
}

/** 某月用量明细 */
export interface MonthUsageDetail {
  /** YYYY-MM */
  month: string
  days: DailyUsagePoint[]
  used: number
  total: number
  renderedVideos: number
  totalMinutes: number
  remainingExports: string
}

/** 充值 / 消费流水 */
export type BillingOrderType = 'recharge' | 'consume'
export type BillingOrderStatus = 'success' | 'pending' | 'failed' | 'refunded'

export interface BillingOrder {
  id: string
  type: BillingOrderType
  /** i18n key：`profile.orderItems.{titleKey}` */
  titleKey: string
  /** 积分变动：充值为正，消费为负 */
  points: number
  /** 实付金额（元）；消费类为 null */
  amount: number | null
  status: BillingOrderStatus
  createdAt: string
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

/** 创作首页精选技能卡片（文案走 i18n `create.skills.items.{id}`） */
export type CreateSkillTone =
  | 'violet'
  | 'sky'
  | 'amber'
  | 'magenta'
  | 'teal'
  | 'rose'

export interface CreateSkill {
  id: string
  tone: CreateSkillTone
  cover: string
  /** 展示用使用次数，如 14.4k / 6 */
  usageLabel: string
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

/** 工作方式偏好（落地视图）：短剧Agent / 画布；free 为历史兼容 */
export type ProjectMode = 'pipeline' | 'canvas' | 'free'

/** 开篇内容来源 */
export type ProjectContentSource = 'blank' | 'screenplay' | 'novel'

/** 新建项目可选参数（名称可空 → 未命名直创） */
export interface CreateProjectInput {
  name?: string
  mode: Extract<ProjectMode, 'pipeline' | 'canvas'>
  untitled?: boolean
  styleId?: string
  styleLabel?: string
  cover?: string | null
  aspectRatio?: ProjectAspectRatio
  note?: string
  summary?: string
  tags?: string[]
  stageLabel?: string
  /** 开篇内容来源；原文路径可配合 episodeCount */
  contentSource?: ProjectContentSource
  /** 创建时生成的集数（默认 1，原文编剧常用） */
  episodeCount?: number
  /**
   * 是否写入项目库。false = 仅内存草稿（未上传剧本不入库）；
   * 默认：未命名 + blank 为 false，其余 true。
   */
  persist?: boolean
}

/** Agent 阶段（项目库进度）：剧本 → 资产 → 分镜 */
export type ProjectStage = 'script' | 'assets' | 'storyboard'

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

/** 小说/原文分析状态（后续由服务端任务回写） */
export type NovelAnalysisStatus = 'analyzing' | 'ready' | 'failed'

/** 分集拆解状态 */
export type NovelEpisodeStatus = 'locked' | 'ready' | 'undecomposed'

/** 人物小传字段（label 由服务端决定，便于扩展） */
export interface NovelProfileField {
  key: string
  label: string
  value: string
}

export interface NovelCharacterProfile {
  id: string
  name: string
  roleType: string
  fields: NovelProfileField[]
}

export interface NovelScriptSummary {
  episodeCount: number
  storyType: string
  audience: string
  coreHook: string
  logline: string
  characters: NovelCharacterProfile[]
  outline: string
}

export interface NovelEpisodeDraft {
  id: string
  index: number
  title: string
  status: NovelEpisodeStatus
  /** 分集大纲摘要（叙事梗概，非剧本格式） */
  outline?: string
  /** 剧本正文；展开时再解析渲染 */
  body: string
}

/** 小说/原文分析整包 — UI 与接口共用，后续直接替换 mock */
export interface NovelAnalysisResult {
  id: string
  projectId: string
  status: NovelAnalysisStatus
  fileName: string
  /** 内容来源：novel 显示 AI 摘要；screenplay 仅分集剧本 */
  sourceKind?: ScriptSourceKind
  originalText: string
  summary: NovelScriptSummary
  episodes: NovelEpisodeDraft[]
  createdAt: string
}

export interface AnalyzeNovelInput {
  projectId: string
  /** 粘贴正文；有 file 时可由服务端提取，前端可为空 */
  rawText: string
  fileName: string
  episodeCount: number
  /** 上传文件（正文提取交给后台） */
  file?: File
}

/** 已有剧本直接导入（不做 AI 解析摘要，只落分集） */
export interface AnalyzeScreenplayInput {
  projectId: string
  rawText: string
  fileName: string
  file?: File
}

/** 剧本资产分类（对齐画布节点：角色/场景/道具 + 其他资产的图/音/视频） */
export type EpisodeAssetCategory =
  | 'character'
  | 'scene'
  | 'prop'
  | 'image'
  | 'audio'
  | 'video'

/** 资产页主 Tab（其他资产下再分图片/音频/视频） */
export type EpisodeAssetTabId = 'character' | 'scene' | 'prop' | 'other'

/** 其他资产子类（对齐画布 image / audio / video） */
export type EpisodeOtherAssetKind = 'image' | 'audio' | 'video'

/** 单条剧本资产（角色 / 场景 / 道具 / 其他媒体） */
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
  /** 其他资产媒体类型（image/audio/video；与 category 一致时可省略） */
  mediaType?: EpisodeOtherAssetKind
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

/** 某一集由 AI 从剧本解析出的资产包（其他资产对齐画布 image/audio/video） */
export interface EpisodeAssetPack {
  episodeId: string
  title: string
  characters: EpisodeAssetItem[]
  scenes: EpisodeAssetItem[]
  props: EpisodeAssetItem[]
  images: EpisodeAssetItem[]
  audios: EpisodeAssetItem[]
  videos: EpisodeAssetItem[]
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
  /** 画布工作流缩略图（首页胶片卡左侧展示） */
  canvasPreview?: string | null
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
  /** 未命名直创；列表用 i18n 展示，可后续重命名 */
  untitled?: boolean
  /** 开篇内容来源（新建时写入，供剧本阶段提示） */
  contentSource?: ProjectContentSource
  /** 集数摘要（列表展示；与 workspace 同步更新） */
  episodeCount?: number
  /** 首版「移动为集」后可标记来源；一般为空 */
  parentProjectId?: string | null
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
  /** 注册时可选邀请码 */
  inviteCode?: string
}

/** 鉴权成功响应 */
export interface AuthSession {
  token: string
  phone: string
  isNewUser: boolean
}

/** 推广积分规则（可配置） */
export interface ReferralRules {
  /** 被邀请人成功出图 1 张 → 邀请人积分 */
  imagePointsPerImage: number
  /** 被邀请人成功出视频 1 秒 → 邀请人积分 */
  videoPointsPerSecond: number
  /** 推广积分兑创作积分比例（1 = 1:1） */
  convertRate: number
  /** 多少推广积分 = ¥1（默认 10，即 1 元 = 10 积分） */
  pointsPerYuan: number
  /** 最低提现金额（元） */
  minWithdrawYuan: number
  /** 奖励结算天数（T+N） */
  settleDays: number
  /** 提现手续费率（0–1） */
  withdrawFeeRate: number
}

/** 推广中心总览 */
export interface ReferralSummary {
  inviteCode: string
  inviteUrl: string
  availablePoints: number
  pendingPoints: number
  lifetimeEarned: number
  convertedPoints: number
  withdrawnYuan: number
  inviteeCount: number
  /** 已产生生成消耗的被邀请人数 */
  activeInviteeCount: number
  rules: ReferralRules
}

/** 被邀请人状态 */
export type InviteeStatus = 'registered' | 'active'

/** 被邀请人记录 */
export interface InviteeRecord {
  id: string
  displayName: string
  phoneMasked: string
  registeredAt: string
  /** 累计成功出图张数 */
  imageCount: number
  /** 累计成功出视频秒数 */
  videoSeconds: number
  /** 已贡献推广积分（含待结算） */
  contributedPoints: number
  pendingPoints: number
  status: InviteeStatus
}

export type InviteeFilter = 'all' | 'registered' | 'active'

/** 推广积分流水类型 */
export type ReferralLedgerType =
  | 'reward_pending'
  | 'reward_available'
  | 'reward_clawback'
  | 'convert'
  | 'withdraw'
  | 'withdraw_refund'

export interface ReferralLedgerItem {
  id: string
  type: ReferralLedgerType
  /** 推广积分变动：入账为正，扣减为负 */
  points: number
  /** 关联人民币（提现/充值实付），无则为 null */
  amountYuan: number | null
  /** 关联被邀请人或订单说明 key */
  noteKey?: string
  noteParams?: Record<string, string | number>
  inviteeId?: string
  createdAt: string
}

/** 提现收款方式 */
export type WithdrawChannel = 'alipay'

/** 提现单状态 */
export type WithdrawStatus =
  | 'reviewing'
  | 'paying'
  | 'paid'
  | 'rejected'
  | 'cancelled'

export interface WithdrawRequest {
  id: string
  points: number
  amountYuan: number
  feeYuan: number
  channel: WithdrawChannel
  /** 脱敏账号 */
  accountMasked: string
  realNameMasked: string
  status: WithdrawStatus
  createdAt: string
  updatedAt: string
}

export interface ReferralConvertPayload {
  points: number
}

export interface ReferralConvertResult {
  convertedPoints: number
  availablePoints: number
  creativePointsGranted: number
}

export interface ReferralWithdrawPayload {
  points: number
  channel: WithdrawChannel
  realName: string
  /** 支付宝账号 */
  account: string
  idNumber: string
}

export interface ReferralWithdrawResult {
  request: WithdrawRequest
  availablePoints: number
}

/** Mock 数据包 */
export interface ReferralMockData {
  summary: ReferralSummary
  invitees: InviteeRecord[]
  ledger: ReferralLedgerItem[]
  withdrawals: WithdrawRequest[]
}
