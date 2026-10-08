import { API_CONFIG, apiRequest, mockDelay } from '../client'
import type {
  NavItem,
  ExampleItem,
  AssetFolder,
  AssetItem,
  CommunityItem,
  PricingPlan,
  UserProfile,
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
import createData from '@/data/mock/create.json'
import chatData from '@/data/mock/chat.json'

export { projectsService } from './projectsService'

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
  bannerImage: string
  cycles: Array<'yearly' | 'quarterly' | 'monthly'>
  defaultCycle: 'yearly' | 'quarterly' | 'monthly'
  plans: PricingPlan[]
}

export const pricingService = {
  async getPricing(): Promise<PricingResponse> {
    if (API_CONFIG.useMock) return mockDelay(pricingData as PricingResponse)
    return apiRequest<PricingResponse>('/pricing')
  },
}

/** 用户资料服务 */
export const profileService = {
  async getProfile(): Promise<UserProfile> {
    if (API_CONFIG.useMock) return mockDelay(profileData as UserProfile)
    return apiRequest<UserProfile>('/profile')
  },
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

