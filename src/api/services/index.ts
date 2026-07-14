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
  ChatInfo,
  ProjectItem,
  ProjectStyleOption,
  ProjectWorkspace,
  ProjectTreeNode,
  WorkflowStageId,
} from '@/types'

import navData from '@/data/mock/navigation.json'
import examplesData from '@/data/mock/examples.json'
import assetsData from '@/data/mock/assets.json'
import communityData from '@/data/mock/community.json'
import pricingData from '@/data/mock/pricing.json'
import profileData from '@/data/mock/profile.json'
import createData from '@/data/mock/create.json'
import chatData from '@/data/mock/chat.json'
import projectsData from '@/data/mock/projects.json'
import projectStylesData from '@/data/mock/project-styles.json'
import projectWorkspacesData from '@/data/mock/project-workspaces.json'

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
    if (API_CONFIG.useMock) return mockDelay(assetsData as AssetsResponse)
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
  plans: PricingPlan[]
  disclaimer: string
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

/** 项目库服务 */
export const projectsService = {
  async getProjects(): Promise<ProjectItem[]> {
    if (API_CONFIG.useMock) return mockDelay(projectsData as ProjectItem[])
    return apiRequest<ProjectItem[]>('/projects')
  },
  async getStyles(): Promise<ProjectStyleOption[]> {
    if (API_CONFIG.useMock) return mockDelay(projectStylesData as ProjectStyleOption[])
    return apiRequest<ProjectStyleOption[]>('/projects/styles')
  },
  async getWorkspace(projectId: string): Promise<ProjectWorkspace> {
    if (API_CONFIG.useMock) {
      const projects = projectsData as ProjectItem[]
      const project = projects.find((p) => p.id === projectId)
      if (!project) throw new Error(`项目不存在: ${projectId}`)

      const workspaces = projectWorkspacesData as Record<
        string,
        { activeNodeId: string | null; activeStage: WorkflowStageId; nodes: ProjectTreeNode[] }
      >
      const ws = workspaces[projectId] ?? {
        activeNodeId: null,
        activeStage: 'script' as WorkflowStageId,
      nodes: [
          {
            id: 'ep1',
            name: '第 1 集',
            type: 'episode' as const,
            parentId: null,
            order: 0,
            stage: 'script' as WorkflowStageId,
            statusLabel: '待开始',
          },
        ],
      }

      return mockDelay({
        project,
        nodes: ws.nodes,
        activeNodeId: ws.activeNodeId ?? ws.nodes.find((n) => n.type === 'episode')?.id ?? null,
        activeStage: ws.activeStage,
      })
    }
    return apiRequest<ProjectWorkspace>(`/projects/${projectId}/workspace`)
  },
}
