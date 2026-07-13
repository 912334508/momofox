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
  | 'assets'
  | 'community'
  | 'chat'
  | 'pricing'
  | 'profile'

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
  variant: 'start' | 'free' | 'space'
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

/** 排序方式 */
export type ExampleSort = 'latest' | 'clicks'
export type CommunitySort = 'latest' | 'hot'
