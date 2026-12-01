import { API_CONFIG, apiRequest, mockDelay } from '../client'
import { canvasService } from './canvasService'
import type {
  CreateProjectInput,
  ProjectContentSource,
  ProjectItem,
  ProjectStyleOption,
  ProjectTreeNode,
  ProjectWorkspace,
  WorkflowStageId,
} from '@/types'
import seedScripts from '@/data/mock/seed-scripts.json'

import projectStylesData from '@/data/mock/project-styles.json'

const PROJECTS_KEY = 'filmflow-projects-v2'
const WORKSPACES_KEY = 'filmflow-project-workspaces-v2'
const ANALYSIS_KEY = 'filmflow-novel-analysis-v2'
const CANVAS_EP_PREFIX = 'filmflow-canvas-ep-v2:'
/** 一次性清空项目库标记：刷新后对本机旧数据生效 */
const EMPTY_ONCE_KEY = 'filmflow-projects-emptied-v3'
const LEGACY_KEYS = [
  'filmflow-projects-v1',
  'filmflow-project-workspaces-v1',
  'filmflow-novel-analysis-v1',
]

type WorkspaceEntry = {
  activeNodeId: string | null
  activeStage: WorkflowStageId
  nodes: ProjectTreeNode[]
}

type WorkspaceStore = Record<string, WorkspaceEntry>

/** 未上传剧本的临时项目：只在内存，不进项目库 */
const draftStore = new Map<string, { project: ProjectItem; workspace: WorkspaceEntry }>()

function purgeLegacyStorage() {
  if (typeof localStorage === 'undefined') return
  if (localStorage.getItem('filmflow-storage-purged-v2')) return
  for (const key of LEGACY_KEYS) localStorage.removeItem(key)
  const stale: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (!k) continue
    if (k.startsWith('filmflow-canvas-ep-v1:')) stale.push(k)
  }
  stale.forEach((k) => localStorage.removeItem(k))
  localStorage.setItem('filmflow-storage-purged-v2', '1')
}

/** 清空项目库及相关画布 / 分析缓存（一次性，避免旧 mock 残留） */
function emptyProjectLibraryOnce() {
  if (typeof localStorage === 'undefined') return
  if (localStorage.getItem(EMPTY_ONCE_KEY)) return
  writeJson(PROJECTS_KEY, [])
  writeJson(WORKSPACES_KEY, {})
  writeJson(ANALYSIS_KEY, {})
  const stale: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (!k) continue
    if (
      k.startsWith(CANVAS_EP_PREFIX) ||
      k.startsWith('filmflow-canvas-ep-v1:') ||
      k === 'filmflow-canvas-doc-v3' ||
      k === 'filmflow-canvas-doc-v2' ||
      k === 'filmflow-canvas-doc'
    ) {
      stale.push(k)
    }
  }
  stale.forEach((k) => localStorage.removeItem(k))
  draftStore.clear()
  localStorage.setItem(EMPTY_ONCE_KEY, '1')
}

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

function hasStoredAnalysis(projectId: string): boolean {
  try {
    const raw = localStorage.getItem(ANALYSIS_KEY)
    if (!raw) return projectId === 'p_wuxia'
    const store = JSON.parse(raw) as Record<string, unknown>
    const hit = store[projectId]
    return hit != null && typeof hit === 'object'
  } catch {
    return false
  }
}

function hasCanvasScriptBody(projectId: string): boolean {
  if (typeof localStorage === 'undefined') return false
  const prefix = `${CANVAS_EP_PREFIX}${projectId}:`
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key?.startsWith(prefix)) continue
    const raw = localStorage.getItem(key) || ''
    // 非空 bodyText（至少若干可见字符）
    if (/"bodyText"\s*:\s*"(?:\\.|[^"\\]){12,}"/.test(raw)) return true
  }
  return false
}

function hasSeedScript(projectId: string): boolean {
  const map = seedScripts as Record<string, Record<string, string>>
  const eps = map[projectId]
  if (!eps) return false
  return Object.values(eps).some((body) => !!body?.trim())
}

/** 是否已有可入库的剧本内容（分析稿 / 画布正文 / 种子 / 来源标记） */
function projectHasScript(project: ProjectItem): boolean {
  if (project.contentSource === 'screenplay' || project.contentSource === 'novel') return true
  if (hasStoredAnalysis(project.id)) return true
  if (hasSeedScript(project.id)) return true
  if (hasCanvasScriptBody(project.id)) return true
  return false
}

function clearProjectSideData(projectId: string) {
  try {
    const raw = localStorage.getItem(ANALYSIS_KEY)
    if (raw) {
      const store = JSON.parse(raw) as Record<string, unknown>
      if (Object.prototype.hasOwnProperty.call(store, projectId)) {
        delete store[projectId]
        localStorage.setItem(ANALYSIS_KEY, JSON.stringify(store))
      }
    }
  } catch {
    /* ignore */
  }
  if (typeof localStorage === 'undefined') return
  const prefix = `${CANVAS_EP_PREFIX}${projectId}:`
  const stale: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key?.startsWith(prefix)) stale.push(key)
  }
  stale.forEach((k) => localStorage.removeItem(k))
}

/** 清理：Agent 未命名且无剧本的项目不进库 */
function purgeScriptlessUntitled(list: ProjectItem[]): ProjectItem[] {
  const store = loadWorkspacesRaw()
  let changed = false
  const next = list.filter((p) => {
    const isPipelineBlankUntitled =
      p.mode === 'pipeline' && (p.untitled || !p.name.trim()) && !projectHasScript(p)
    if (isPipelineBlankUntitled) {
      changed = true
      delete store[p.id]
      clearProjectSideData(p.id)
      draftStore.delete(p.id)
      return false
    }
    return true
  })
  if (changed) {
    writeJson(WORKSPACES_KEY, store)
    writeJson(PROJECTS_KEY, next)
  }
  return next
}

function loadWorkspacesRaw(): WorkspaceStore {
  purgeLegacyStorage()
  const stored = readJson<WorkspaceStore>(WORKSPACES_KEY)
  // 已写入过（含空对象）则不再灌种子，便于清空项目库后保持为空
  if (stored) return stored
  const seed = seedWorkspaces()
  writeJson(WORKSPACES_KEY, seed)
  return seed
}

function seedProjects(): ProjectItem[] {
  return []
}

function seedWorkspaces(): WorkspaceStore {
  return {}
}

function episodeCountOf(store: WorkspaceStore, projectId: string): number {
  const nodes = store[projectId]?.nodes
  if (!nodes?.length) return 1
  return Math.max(1, nodes.filter((n) => n.type === 'episode').length)
}

function loadProjects(): ProjectItem[] {
  purgeLegacyStorage()
  emptyProjectLibraryOnce()
  const stored = readJson<ProjectItem[]>(PROJECTS_KEY)
  // 已写入过（含空数组）则不再灌种子
  let list = stored ?? seedProjects()
  if (!stored) writeJson(PROJECTS_KEY, list)
  list = purgeScriptlessUntitled(list)
  const store = loadWorkspacesRaw()
  return list.map((p) => ({
    ...p,
    episodeCount: p.episodeCount ?? episodeCountOf(store, p.id),
  }))
}

function saveProjects(list: ProjectItem[]) {
  writeJson(PROJECTS_KEY, list)
}

function loadWorkspaces(): WorkspaceStore {
  return loadWorkspacesRaw()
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

function ensureWorkspace(project: ProjectItem, store: WorkspaceStore): WorkspaceEntry {
  const existing = store[project.id]
  if (existing?.nodes?.length) return existing
  const epName = project.name?.trim() || 'default'
  const node = {
    ...defaultEpisodeNode(epName, 0),
    id: 'ep_default',
  }
  const ws: WorkspaceEntry = {
    activeNodeId: node.id,
    activeStage: 'script',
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

function resolveProject(projectId: string): ProjectItem {
  const draft = draftStore.get(projectId)
  if (draft) return draft.project
  return findProject(loadProjects(), projectId)
}

function shouldPersistCreate(input: CreateProjectInput): boolean {
  if (typeof input.persist === 'boolean') return input.persist
  // 自由画布可直接入库；Agent 未命名空白等上传剧本后再入库
  if (input.mode === 'canvas') return true
  const untitled = input.untitled || !input.name?.trim()
  const source = input.contentSource ?? 'blank'
  if (untitled && source === 'blank') return false
  return true
}

function buildWorkspaceNodes(item: ProjectItem, episodeCount: number): ProjectTreeNode[] {
  const stamp = Date.now().toString(36)
  const untitled = !!item.untitled
  return Array.from({ length: episodeCount }, (_, i) => {
    const epName =
      episodeCount === 1 && untitled
        ? ''
        : episodeCount === 1 && item.name.trim()
          ? item.name.trim()
          : `第${i + 1}集`
    return {
      ...defaultEpisodeNode(epName, i),
      id: i === 0 ? 'ep_default' : `ep_${stamp}_${i}`,
    }
  })
}

function touchProject(project: ProjectItem) {
  project.updatedAt = new Date().toISOString()
  const draft = draftStore.get(project.id)
  if (draft) {
    draft.project = project
    return
  }
  const list = loadProjects()
  const idx = list.findIndex((p) => p.id === project.id)
  if (idx >= 0) {
    list[idx] = project
    saveProjects(list)
  }
}

function saveWorkspaceFor(projectId: string, ws: WorkspaceEntry) {
  const draft = draftStore.get(projectId)
  if (draft) {
    draft.workspace = ws
    return
  }
  const store = loadWorkspaces()
  store[projectId] = ws
  saveWorkspaces(store)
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
      const draft = draftStore.get(projectId)
      if (draft) {
        return mockDelay({
          project: { ...draft.project },
          nodes: [...draft.workspace.nodes],
          activeNodeId:
            draft.workspace.activeNodeId ??
            draft.workspace.nodes.find((n) => n.type === 'episode')?.id ??
            null,
          activeStage: draft.workspace.activeStage,
        })
      }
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

  /** 是否仍为未入库草稿 */
  isDraft(projectId: string): boolean {
    return draftStore.has(projectId)
  },

  /**
   * 上传剧本后写入项目库；已入库则只更新来源等字段。
   */
  async commitDraft(
    projectId: string,
    patch?: { contentSource?: ProjectContentSource; statusLabel?: string },
  ): Promise<ProjectItem> {
    if (!API_CONFIG.useMock) {
      return apiRequest<ProjectItem>(`/projects/${projectId}/commit`, {
        method: 'POST',
        body: JSON.stringify(patch ?? {}),
      })
    }
    const draft = draftStore.get(projectId)
    if (draft) {
      const project = {
        ...draft.project,
        ...patch,
        contentSource: patch?.contentSource ?? draft.project.contentSource,
        updatedAt: new Date().toISOString(),
        status: 'active' as const,
      }
      const list = loadProjects()
      list.unshift(project)
      saveProjects(list)
      const store = loadWorkspaces()
      store[projectId] = draft.workspace
      saveWorkspaces(store)
      draftStore.delete(projectId)
      return mockDelay({ ...project })
    }
    const list = loadProjects()
    const project = findProject(list, projectId)
    if (patch?.contentSource) project.contentSource = patch.contentSource
    project.updatedAt = new Date().toISOString()
    if (project.status === 'draft') project.status = 'active'
    saveProjects(list)
    return mockDelay({ ...project })
  },

  /**
   * 丢弃未入库草稿（返回首页且未上传剧本时调用）。
   * 已入库项目不受影响。
   */
  async discardDraft(projectId: string): Promise<boolean> {
    if (!API_CONFIG.useMock) {
      await apiRequest(`/projects/${projectId}/discard`, { method: 'POST' })
      return true
    }
    if (!draftStore.has(projectId)) return false
    draftStore.delete(projectId)
    clearProjectSideData(projectId)
    await mockDelay(undefined)
    return true
  },

  async createProject(input: CreateProjectInput): Promise<ProjectItem> {
    if (!API_CONFIG.useMock) {
      return apiRequest<ProjectItem>('/projects', {
        method: 'POST',
        body: JSON.stringify(input),
      })
    }

    const untitled = input.untitled || !input.name?.trim()
    const now = new Date().toISOString()
    const episodeCount = Math.max(1, Math.min(input.episodeCount ?? 1, 200))
    const persist = shouldPersistCreate(input)
    const item: ProjectItem = {
      id: `p_${Date.now()}`,
      name: untitled ? '' : input.name!.trim(),
      cover: input.cover ?? null,
      mode: input.mode,
      status: persist ? 'draft' : 'draft',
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
      contentSource: input.contentSource ?? 'blank',
      episodeCount,
      updatedAt: now,
      createdAt: now,
    }
    const nodes = buildWorkspaceNodes(item, episodeCount)
    const workspace: WorkspaceEntry = {
      activeNodeId: nodes[0]!.id,
      activeStage: 'script',
      nodes,
    }

    if (!persist) {
      draftStore.set(item.id, { project: item, workspace })
      return mockDelay({ ...item })
    }

    const list = loadProjects()
    list.unshift(item)
    saveProjects(list)
    const store = loadWorkspaces()
    store[item.id] = workspace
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
    const project = resolveProject(projectId)
    const trimmed = name.trim()
    project.name = trimmed
    project.untitled = !trimmed
    touchProject(project)
    return mockDelay({ ...project })
  },

  async updateProject(projectId: string, patch: Partial<ProjectItem>): Promise<ProjectItem> {
    if (!API_CONFIG.useMock) {
      return apiRequest<ProjectItem>(`/projects/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
    }
    const project = resolveProject(projectId)
    Object.assign(project, patch)
    touchProject(project)
    return mockDelay({ ...project })
  },

  async deleteProject(projectId: string): Promise<void> {
    if (!API_CONFIG.useMock) {
      await apiRequest(`/projects/${projectId}`, { method: 'DELETE' })
      return
    }
    draftStore.delete(projectId)
    const list = loadProjects().filter((p) => p.id !== projectId)
    saveProjects(list)
    const store = loadWorkspaces()
    delete store[projectId]
    saveWorkspaces(store)
    clearProjectSideData(projectId)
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
    const ws: WorkspaceEntry = {
      nodes: state.nodes,
      activeNodeId: state.activeNodeId,
      activeStage: state.activeStage,
    }
    saveWorkspaceFor(projectId, ws)
    const project = resolveProject(projectId)
    project.episodeCount = state.nodes.filter((n) => n.type === 'episode').length
    touchProject(project)
    await mockDelay(undefined)
  },

  async addEpisode(projectId: string, name: string): Promise<ProjectTreeNode> {
    if (!API_CONFIG.useMock) {
      return apiRequest<ProjectTreeNode>(`/projects/${projectId}/episodes`, {
        method: 'POST',
        body: JSON.stringify({ name }),
      })
    }
    const project = resolveProject(projectId)
    const draft = draftStore.get(projectId)
    const ws = draft
      ? draft.workspace
      : ensureWorkspace(project, loadWorkspaces())
    const untitled = !name.trim()
    const node: ProjectTreeNode = {
      ...defaultEpisodeNode(untitled ? '' : name.trim(), ws.nodes.length),
      id: `ep_${Date.now().toString(36)}`,
      statusLabel: '',
    }
    ws.nodes.push(node)
    saveWorkspaceFor(projectId, ws)
    project.episodeCount = ws.nodes.filter((n) => n.type === 'episode').length
    touchProject(project)
    return mockDelay(node)
  },

  async renameEpisode(projectId: string, episodeId: string, name: string): Promise<ProjectTreeNode> {
    if (!API_CONFIG.useMock) {
      return apiRequest<ProjectTreeNode>(`/projects/${projectId}/episodes/${episodeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      })
    }
    const project = resolveProject(projectId)
    const draft = draftStore.get(projectId)
    const ws = draft
      ? draft.workspace
      : ensureWorkspace(project, loadWorkspaces())
    const node = ws.nodes.find((n) => n.id === episodeId)
    if (!node) throw new Error(`剧集不存在: ${episodeId}`)
    node.name = name.trim()
    saveWorkspaceFor(projectId, ws)
    touchProject(project)
    return mockDelay({ ...node })
  },

  async deleteEpisode(projectId: string, episodeId: string): Promise<void> {
    if (!API_CONFIG.useMock) {
      await apiRequest(`/projects/${projectId}/episodes/${episodeId}`, { method: 'DELETE' })
      return
    }
    const project = resolveProject(projectId)
    const draft = draftStore.get(projectId)
    const ws = draft
      ? draft.workspace
      : ensureWorkspace(project, loadWorkspaces())
    const episodes = ws.nodes.filter((n) => n.type === 'episode')
    if (episodes.length <= 1) throw new Error('至少保留一集')
    ws.nodes = ws.nodes.filter((n) => n.id !== episodeId)
    if (ws.activeNodeId === episodeId) {
      ws.activeNodeId = ws.nodes.find((n) => n.type === 'episode')?.id ?? null
    }
    saveWorkspaceFor(projectId, ws)
    project.episodeCount = ws.nodes.filter((n) => n.type === 'episode').length
    touchProject(project)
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
