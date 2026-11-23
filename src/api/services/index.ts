import { API_CONFIG, apiRequest, mockDelay } from '../client'
import type {
  NavItem,
  ExampleItem,
  AssetFolder,
  AssetItem,
  CommunityItem,
  PricingPlan,
  PricingExampleModel,
  UserProfile,
  BillingOrder,
  MonthUsageDetail,
  CreateCard,
  CreateSkill,
  ChatInfo,
} from '@/types'

import navData from '@/data/mock/navigation.json'
import examplesData from '@/data/mock/examples.json'
import assetsData from '@/data/mock/assets.json'
import communityData from '@/data/mock/community.json'
import pricingData from '@/data/mock/pricing.json'
import profileData from '@/data/mock/profile.json'
import billingOrdersData from '@/data/mock/billing-orders.json'
import createData from '@/data/mock/create.json'
import chatData from '@/data/mock/chat.json'

export { projectsService } from './projectsService'
export { referralService } from './referralService'

/** 导航配置服务 */
export const navigationService = {
  async getNavItems(): Promise<NavItem[]> {
    if (API_CONFIG.useMock) return mockDelay(navData as NavItem[])
    return apiRequest<NavItem[]>('/navigation')
  },
}

/** 示例作品服务 */
export const examplesService = {
  async getExamples(): Promise<ExampleItem[]> {
    if (API_CONFIG.useMock) return mockDelay(examplesData as ExampleItem[])
    return apiRequest<ExampleItem[]>('/examples')
  },
}

/** 资产库服务 */
export interface AssetsResponse {
  folders: AssetFolder[]
  items: Record<string, AssetItem[]>
}

export const assetsService = {
  async getAssets(): Promise<AssetsResponse> {
    if (API_CONFIG.useMock) {
      const data = assetsData as AssetsResponse
      // 项目库清空后资产库同步为空，仅保留分类目录
      const items: Record<string, AssetItem[]> = {}
      for (const folder of data.folders) items[folder.id] = []
      return mockDelay({ folders: data.folders, items })
    }
    return apiRequest<AssetsResponse>('/assets')
  },
}

/** 社区作品服务 */
export const communityService = {
  async getCommunity(): Promise<CommunityItem[]> {
    if (API_CONFIG.useMock) return mockDelay(communityData as CommunityItem[])
    return apiRequest<CommunityItem[]>('/community')
  },
}

/** 定价方案服务 */
export interface PricingResponse {
  /** 对比基准套餐 id（入门档，用于「省多少」） */
  basePlanId: string
  /** 展示换算：1 积分 ≈ 多少元 */
  yuanPerPoint: number
  /** 对照表示例时长（秒），如 60 / 600 / 3600 */
  exampleDurationsSec: number[]
  /** 同模型同时长对照用的示例模型 */
  exampleModels: PricingExampleModel[]
  plans: PricingPlan[]
}

export const pricingService = {
  async getPricing(): Promise<PricingResponse> {
    if (API_CONFIG.useMock) return mockDelay(pricingData as PricingResponse)
    return apiRequest<PricingResponse>('/pricing')
  },
}

const PROFILE_STORAGE_KEY = 'filmflow_user_profile'

type StoredProfilePatch = Pick<UserProfile, 'name' | 'avatar'>

function readStoredProfile(): StoredProfilePatch | null {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredProfilePatch>
    if (!parsed || typeof parsed !== 'object') return null
    return {
      name: typeof parsed.name === 'string' ? parsed.name : '',
      avatar: typeof parsed.avatar === 'string' ? parsed.avatar : '',
    }
  } catch {
    return null
  }
}

function writeStoredProfile(patch: StoredProfilePatch) {
  localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(patch))
}

function mergeProfile(base: UserProfile, stored: StoredProfilePatch | null): UserProfile {
  if (!stored) return { ...base, usage: { ...base.usage } }
  return {
    ...base,
    usage: { ...base.usage },
    name: stored.name.trim() || base.name,
    avatar: stored.avatar.trim() || base.avatar,
  }
}

/** 用户资料服务 */
export const profileService = {
  async getProfile(): Promise<UserProfile> {
    if (API_CONFIG.useMock) {
      const base = profileData as UserProfile
      return mockDelay(mergeProfile(base, readStoredProfile()))
    }
    return apiRequest<UserProfile>('/profile')
  },

  async updateProfile(patch: Partial<StoredProfilePatch>): Promise<UserProfile> {
    if (API_CONFIG.useMock) {
      const base = profileData as UserProfile
      const current = mergeProfile(base, readStoredProfile())
      const next: StoredProfilePatch = {
        name: (patch.name ?? current.name).trim() || current.name,
        avatar: (patch.avatar ?? current.avatar).trim() || current.avatar,
      }
      writeStoredProfile(next)
      return mockDelay(mergeProfile(base, next), 220)
    }
    return apiRequest<UserProfile>('/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  async getBillingOrders(): Promise<BillingOrder[]> {
    if (API_CONFIG.useMock) return mockDelay(billingOrdersData as BillingOrder[])
    return apiRequest<BillingOrder[]>('/profile/orders')
  },

  /** 可切换月份列表（近 6 个月，含当月） */
  async getUsageMonths(): Promise<string[]> {
    if (API_CONFIG.useMock) return mockDelay(listRecentMonths(6), 40)
    return apiRequest<string[]>('/profile/usage/months')
  },

  async getMonthUsage(month: string): Promise<MonthUsageDetail> {
    if (API_CONFIG.useMock) return mockDelay(buildMockMonthUsage(month), 120)
    return apiRequest<MonthUsageDetail>(`/profile/usage/${month}`)
  },
}

function listRecentMonths(count: number): string[] {
  const now = new Date()
  const months: string[] = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    months.push(formatMonthKey(d.getFullYear(), d.getMonth() + 1))
  }
  return months
}

function formatMonthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`
}

function seededUnit(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

function buildMockMonthUsage(month: string): MonthUsageDetail {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  const now = new Date()
  const year = match ? Number(match[1]) : now.getFullYear()
  const mon = match ? Number(match[2]) : now.getMonth() + 1
  const daysInMonth = new Date(year, mon, 0).getDate()
  const isCurrent = year === now.getFullYear() && mon === now.getMonth() + 1
  const today = now.getDate()

  const days = []
  let used = 0
  for (let day = 1; day <= daysInMonth; day++) {
    if (isCurrent && day > today) {
      days.push({ day, points: 0 })
      continue
    }
    const points = Math.round(18 + seededUnit(year * 10000 + mon * 100 + day) * 150)
    used += points
    days.push({ day, points })
  }

  const base = profileData as UserProfile
  // 当月对齐资料总用量，按比例缩放每日柱
  if (isCurrent && used > 0 && base.usage.used > 0) {
    const scale = base.usage.used / used
    used = 0
    for (const item of days) {
      if (item.points <= 0) continue
      item.points = Math.max(1, Math.round(item.points * scale))
      used += item.points
    }
  }

  return {
    month: formatMonthKey(year, mon),
    days,
    used,
    total: base.usage.total,
    renderedVideos: isCurrent
      ? base.usage.renderedVideos
      : Math.max(8, Math.round(used / 60)),
    totalMinutes: isCurrent ? base.usage.totalMinutes : Math.max(20, Math.round(used / 18)),
    remainingExports: isCurrent
      ? base.usage.remainingExports
      : `${Math.max(0, Math.round((base.usage.total - used) / 80))} 次 4K 导出`,
  }
}

/** 创作首页服务 */
export interface CreatePageData {
  cards: CreateCard[]
  skills: CreateSkill[]
  hero: {
    title: string
    highlight: string
    tagline: string
    descriptions: string[]
  }
}

export const createService = {
  async getCreatePage(): Promise<CreatePageData> {
    if (API_CONFIG.useMock) return mockDelay(createData as CreatePageData)
    return apiRequest<CreatePageData>('/create')
  },
}

/** 交流群服务 */
export const chatService = {
  async getChatInfo(): Promise<ChatInfo> {
    if (API_CONFIG.useMock) return mockDelay(chatData as ChatInfo)
    return apiRequest<ChatInfo>('/chat')
  },
}

