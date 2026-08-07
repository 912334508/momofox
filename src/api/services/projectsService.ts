import { API_CONFIG, apiRequest, mockDelay } from '../client'
import { canvasService } from './canvasService'
import type {
  CreateProjectInput,
  ProjectItem,
  ProjectStyleOption,
  ProjectTreeNode,
  ProjectWorkspace,
  WorkflowStageId,
} from '@/types'

import projectsSeed from '@/data/mock/projects.json'
import projectStylesData from '@/data/mock/project-styles.json'
import projectWorkspacesSeed from '@/data/mock/project-workspaces.json'

const PROJECTS_KEY = 'filmflow-projects-v1'
const WORKSPACES_KEY = 'filmflow-project-workspaces-v1'

type WorkspaceStore = Record<
  string,
  { activeNodeId: string | null; activeStage: WorkflowStageId; nodes: ProjectTreeNode[] }
>

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
}

function seedProjects(): ProjectItem[] {
  return structuredClone(projectsSeed as ProjectItem[])
}

function seedWorkspaces(): WorkspaceStore {
  return structuredClone(projectWorkspacesSeed as WorkspaceStore)
}

function loadProjects(): ProjectItem[] {
  const stored = readJson<ProjectItem[]>(PROJECTS_KEY)
  if (stored?.length) return stored
  const seed = seedProjects()
  writeJson(PROJECTS_KEY, seed)
  return seed
}

function saveProjects(list: ProjectItem[]) {
  writeJson(PROJECTS_KEY, list)
}

function loadWorkspaces(): WorkspaceStore {
  const stored = readJson<WorkspaceStore>(WORKSPACES_KEY)
  if (stored && Object.keys(stored).length) return stored
  const seed = seedWorkspaces()
  writeJson(WORKSPACES_KEY, seed)
  return seed
}

function saveWorkspaces(store: WorkspaceStore) {
  writeJson(WORKSPACES_KEY, store)
}

function defaultEpisodeNode(name: string, order = 0): ProjectTreeNode {
  return {
    id: `ep_${Date.now().toString(36)}_${order}`,
    name,
    type: 'episode',
    parentId: null,
    order,
    stage: 'script',
    statusLabel: '',
  }
}

function ensureWorkspace(project: ProjectItem, store: WorkspaceStore): WorkspaceStore[string] {
  const existing = store[project.id]
  if (existing?.nodes?.length) return existing
  const epName = project.name?.trim() || 'default'
  const node = {
    ...defaultEpisodeNode(epName, 0),
    id: 'ep_default',
  }
  const ws = {
    activeNodeId: node.id,
    activeStage: 'script' as WorkflowStageId,
    nodes: [node],
  }
  store[project.id] = ws
  return ws
}

function findProject(list: ProjectItem[], id: string) {
  const project = list.find((p) => p.id === id)
  if (!project) throw new Error(`项目不存在: ${id}`)
  return project
}

/** 项目库服务 — mock + localStorage 持久化 */
export const projectsService = {
  async getProjects(): Promise<ProjectItem[]> {
    if (API_CONFIG.useMock) return mockDelay(loadProjects())
    return apiRequest<ProjectItem[]>('/projects')
  },

  async getStyles(): Promise<ProjectStyleOption[]> {
    if (API_CONFIG.useMock) return mockDelay(projectStylesData as ProjectStyleOption[])
    return apiRequest<ProjectStyleOption[]>('/projects/styles')
  },

  async getWorkspace(projectId: string): Promise<ProjectWorkspace> {
    if (API_CONFIG.useMock) {
      const list = loadProjects()
      const project = findProject(list, projectId)
      const store = loadWorkspaces()
      const ws = ensureWorkspace(project, store)
      saveWorkspaces(store)
      return mockDelay({
        project,
        nodes: [...ws.nodes],
        activeNodeId: ws.activeNodeId ?? ws.nodes.find((n) => n.type === 'episode')?.id ?? null,
        activeStage: ws.activeStage,
      })
    }
    return apiRequest<ProjectWorkspace>(`/projects/${projectId}/workspace`)
  },

  /** 取项目当前/默认集 id，供打开画布用 */
  async getActiveEpisodeId(projectId: string): Promise<string> {
    const ws = await this.getWorkspace(projectId)
    return (
      ws.activeNodeId ??
      ws.nodes.find((n) => n.type === 'episode')?.id ??
      'ep_default'
    )
  },

  async createProject(input: CreateProjectInput): Promise<ProjectItem> {
    if (!API_CONFIG.useMock) {
      return apiRequest<ProjectItem>('/projects', {
        method: 'POST',
        body: JSON.stringify(input),
      })
    }

    const list = loadProjects()
    const untitled = input.untitled || !input.name?.trim()
    const now = new Date().toISOString()
    const item: ProjectItem = {
      id: `p_${Date.now()}`,
      name: untitled ? '' : input.name!.trim(),
      cover: input.cover ?? null,
      mode: input.mode,
      status: 'draft',
      stage: 'script',
      stageLabel: input.stageLabel ?? '',
      stageIndex: 0,
      progress: 0,
      styleId: input.styleId,
      styleLabel: input.styleLabel,
      aspectRatio: input.aspectRatio ?? '16:9',
      note: input.note,
      summary: input.summary,
      tags: input.tags ?? [],
      pinned: false,
      untitled,
      updatedAt: now,
      createdAt: now,
    }
    list.unshift(item)
    saveProjects(list)

    const store = loadWorkspaces()
    const epName = item.name.trim() || 'default'
    store[item.id] = {
      activeNodeId: 'ep_default',
      activeStage: 'script',
      nodes: [{ ...defaultEpisodeNode(epName, 0), id: 'ep_default' }],
    }
    saveWorkspaces(store)
    return mockDelay(item)
  },

  async renameProject(projectId: string, name: string): Promise<ProjectItem> {
    if (!API_CONFIG.useMock) {
      return apiRequest<ProjectItem>(`/projects/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      })
    }
    const list = loadProjects()
    const project = findProject(list, projectId)
    const trimmed = name.trim()
    project.name = trimmed
    project.untitled = !trimmed
    project.updatedAt = new Date().toISOString()
    saveProjects(list)
    return mockDelay({ ...project })
  },

  async updateProject(projectId: string, patch: Partial<ProjectItem>): Promise<ProjectItem> {
    if (!API_CONFIG.useMock) {
      return apiRequest<ProjectItem>(`/projects/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
    }
    const list = loadProjects()
    const project = findProject(list, projectId)
    Object.assign(project, patch, { updatedAt: new Date().toISOString() })
    saveProjects(list)
    return mockDelay({ ...project })
  },

  async deleteProject(projectId: string): Promise<void> {
    if (!API_CONFIG.useMock) {
      await apiRequest(`/projects/${projectId}`, { method: 'DELETE' })
      return
    }
    const list = loadProjects().filter((p) => p.id !== projectId)
    saveProjects(list)
    const store = loadWorkspaces()
    delete store[projectId]
    saveWorkspaces(store)
    await mockDelay(undefined)
  },

  async saveWorkspaceState(
    projectId: string,
    state: { nodes: ProjectTreeNode[]; activeNodeId: string | null; activeStage: WorkflowStageId },
  ): Promise<void> {
    if (!API_CONFIG.useMock) {
      await apiRequest(`/projects/${projectId}/workspace`, {
        method: 'PUT',
        body: JSON.stringify(state),
      })
      return
    }
    const store = loadWorkspaces()
    store[projectId] = {
      nodes: state.nodes,
      activeNodeId: state.activeNodeId,
      activeStage: state.activeStage,
    }
    saveWorkspaces(store)
    const list = loadProjects()
    const project = list.find((p) => p.id === projectId)
    if (project) {
      project.updatedAt = new Date().toISOString()
      saveProjects(list)
    }
    await mockDelay(undefined)
  },

  async addEpisode(projectId: string, name: string): Promise<ProjectTreeNode> {
    if (!API_CONFIG.useMock) {
      return apiRequest<ProjectTreeNode>(`/projects/${projectId}/episodes`, {
        method: 'POST',
        body: JSON.stringify({ name }),
      })
    }
    const list = loadProjects()
    const project = findProject(list, projectId)
    const store = loadWorkspaces()
    const ws = ensureWorkspace(project, store)
    const untitled = !name.trim()
    const node: ProjectTreeNode = {
      ...defaultEpisodeNode(untitled ? '' : name.trim(), ws.nodes.length),
      id: `ep_${Date.now().toString(36)}`,
      statusLabel: '',
    }
    ws.nodes.push(node)
    ws.activeNodeId = node.id
    ws.activeStage = 'script'
    saveWorkspaces(store)
    project.updatedAt = new Date().toISOString()
    saveProjects(list)
    return mockDelay(node)
  },

  async renameEpisode(projectId: string, episodeId: string, name: string): Promise<ProjectTreeNode> {
    if (!API_CONFIG.useMock) {
      return apiRequest<ProjectTreeNode>(`/projects/${projectId}/episodes/${episodeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      })
    }
    const list = loadProjects()
    const project = findProject(list, projectId)
    const store = loadWorkspaces()
    const ws = ensureWorkspace(project, store)
    const node = ws.nodes.find((n) => n.id === episodeId)
    if (!node) throw new Error(`剧集不存在: ${episodeId}`)
    node.name = name.trim()
    saveWorkspaces(store)
    project.updatedAt = new Date().toISOString()
    saveProjects(list)
    return mockDelay({ ...node })
  },

  async deleteEpisode(projectId: string, episodeId: string): Promise<void> {
    if (!API_CONFIG.useMock) {
      await apiRequest(`/projects/${projectId}/episodes/${episodeId}`, { method: 'DELETE' })
      return
    }
    const list = loadProjects()
    const project = findProject(list, projectId)
    const store = loadWorkspaces()
    const ws = ensureWorkspace(project, store)
    const episodes = ws.nodes.filter((n) => n.type === 'episode')
    if (episodes.length <= 1) throw new Error('至少保留一集')
    ws.nodes = ws.nodes.filter((n) => n.id !== episodeId)
    if (ws.activeNodeId === episodeId) {
      ws.activeNodeId = ws.nodes.find((n) => n.type === 'episode')?.id ?? null
    }
    saveWorkspaces(store)
    project.updatedAt = new Date().toISOString()
    saveProjects(list)
    await mockDelay(undefined)
  },

  /**
   * 将扁平/未命名项目收成目标项目下的一集，并迁移画布文档 key。
   * 源项目删除。
   */
  async moveUntitledAsEpisode(
    sourceProjectId: string,
    targetProjectId: string,
    episodeName?: string,
  ): Promise<{ targetProjectId: string; episodeId: string }> {
    if (!API_CONFIG.useMock) {
      return apiRequest(`/projects/${sourceProjectId}/move-as-episode`, {
        method: 'POST',
        body: JSON.stringify({ targetProjectId, episodeName }),
      })
    }
    if (sourceProjectId === targetProjectId) {
      throw new Error('不能移动到自身')
    }

    const list = loadProjects()
    const source = findProject(list, sourceProjectId)
    const target = findProject(list, targetProjectId)
    const store = loadWorkspaces()
    const sourceWs = ensureWorkspace(source, store)
    const targetWs = ensureWorkspace(target, store)

    const sourceEp =
      sourceWs.nodes.find((n) => n.id === sourceWs.activeNodeId) ??
      sourceWs.nodes.find((n) => n.type === 'episode')
    if (!sourceEp) throw new Error('源项目没有可移动的集')

    const name =
      episodeName?.trim() ||
      source.name.trim() ||
      sourceEp.name.trim() ||
      ''

    const newEp: ProjectTreeNode = {
      ...defaultEpisodeNode(name, targetWs.nodes.length),
      id: `ep_${Date.now().toString(36)}`,
      stage: sourceEp.stage,
      statusLabel: sourceEp.statusLabel,
    }
    targetWs.nodes.push(newEp)
    targetWs.activeNodeId = newEp.id
    saveWorkspaces(store)

    await canvasService.migrateEpisodeDoc(
      { projectId: sourceProjectId, episodeId: sourceEp.id },
      { projectId: targetProjectId, episodeId: newEp.id },
    )

    delete store[sourceProjectId]
    saveWorkspaces(store)
    saveProjects(list.filter((p) => p.id !== sourceProjectId))

    target.updatedAt = new Date().toISOString()
    const next = loadProjects()
    const t = next.find((p) => p.id === targetProjectId)
    if (t) {
      t.updatedAt = target.updatedAt
      saveProjects(next)
    }

    return mockDelay({ targetProjectId, episodeId: newEp.id })
  },
}
