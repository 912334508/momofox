import { API_CONFIG } from '@/api/client'
import { canvasService, type CanvasDocScope } from '@/api/services/canvasService'
import { canvasAssetService } from '@/api/services/canvasAssetService'
import { projectsService } from '@/api/services/projectsService'
import { scriptAnalysisService } from '@/api/services/scriptAnalysisService'
import type {
  CanvasDocument,
  CanvasFlowNode,
  CanvasNodeKind,
  CanvasScriptSourceKind,
} from '@/types/canvas'
import { createEmptyNodeData, defaultSizeFor } from '@/types/canvas'
import { randomCanvasTestImage } from '@/data/mock/canvas-test-images'
import type {
  EpisodeAssetCategory,
  EpisodeAssetItem,
  EpisodeAssetPack,
  NovelAnalysisResult,
  ProjectWorkspace,
  WorkflowStageId,
} from '@/types'
import type { LocationQueryRaw, RouteLocationRaw } from 'vue-router'
import { mergeOrigin, type NavOrigin } from '@/utils/navOrigin'

export type EpisodeCanvasKey = {
  projectId: string
  episodeId: string
}

function scopeOf(key: EpisodeCanvasKey): CanvasDocScope {
  return { mode: 'episode', projectId: key.projectId, episodeId: key.episodeId }
}

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function plainFromHtml(raw?: string) {
  if (!raw) return ''
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function besideOffsetX(kind: CanvasNodeKind, width?: number) {
  const base = width ?? defaultSizeFor(kind).width
  const pad = kind === 'text' || kind === 'script' ? 160 : kind === 'assetGroup' ? 200 : 100
  return base + pad
}

/** 剧集画布深链 */
export function episodeCanvasRoute(
  key: EpisodeCanvasKey,
  options?: {
    nodeId?: string
    from?: WorkflowStageId
    origin?: NavOrigin
  },
): RouteLocationRaw {
  const query: LocationQueryRaw = {
    projectId: key.projectId,
    episodeId: key.episodeId,
  }
  if (options?.nodeId) query.nodeId = options.nodeId
  if (options?.from) query.from = options.from
  return { name: 'canvas', query: mergeOrigin(query, options?.origin ?? 'studio') }
}

export function findPrimaryScriptNode(doc: CanvasDocument): CanvasFlowNode | undefined {
  return doc.nodes.find((n) => n.type === 'script')
}

/** 确保剧集画布存在，且至少有一个主 script 节点 */
export async function ensureEpisodeCanvas(
  key: EpisodeCanvasKey,
  options?: { title?: string },
): Promise<{ doc: CanvasDocument; scriptNode: CanvasFlowNode }> {
  const scope = scopeOf(key)
  let doc = await canvasService.getOrCreate(scope)
  if (options?.title && !doc.title) {
    doc = { ...doc, title: options.title, updatedAt: new Date().toISOString() }
  }

  let scriptNode = findPrimaryScriptNode(doc)
  if (!scriptNode) {
    scriptNode = {
      id: uid('script'),
      type: 'script',
      position: { x: 120, y: 160 },
      data: createEmptyNodeData('script', '剧本'),
    }
    doc = {
      ...doc,
      nodes: [...doc.nodes, scriptNode],
      updatedAt: new Date().toISOString(),
    }
    await canvasService.save(doc, scope)
  }

  return { doc, scriptNode }
}

export async function readEpisodeScriptBody(key: EpisodeCanvasKey): Promise<string> {
  const { scriptNode } = await ensureEpisodeCanvas(key)
  return scriptNode.data.bodyText ?? ''
}

export async function writeEpisodeScriptBody(
  key: EpisodeCanvasKey,
  bodyText: string,
  options?: {
    title?: string
    scriptSourceKind?: CanvasScriptSourceKind
    scriptSourceFileName?: string
    markReady?: boolean
    /** 默认会把正文回写到 Agent 大纲对应分集 */
    syncAnalysis?: boolean
  },
): Promise<CanvasDocument> {
  const scope = scopeOf(key)
  const { doc, scriptNode } = await ensureEpisodeCanvas(key, options)
  const nextNodes = doc.nodes.map((n) =>
    n.id === scriptNode.id
      ? {
          ...n,
          data: {
            ...n.data,
            bodyText,
            title: n.data.title || '剧本',
            ...(options?.scriptSourceKind
              ? { scriptSourceKind: options.scriptSourceKind }
              : {}),
            ...(options?.scriptSourceFileName !== undefined
              ? { scriptSourceFileName: options.scriptSourceFileName }
              : {}),
            ...(options?.markReady
              ? { status: 'ready' as const, errorMessage: undefined }
              : {}),
          },
        }
      : n,
  )
  const next: CanvasDocument = {
    ...doc,
    title: options?.title || doc.title,
    nodes: nextNodes,
    updatedAt: new Date().toISOString(),
  }
  await canvasService.save(next, scope)
  if (options?.syncAnalysis !== false) {
    await syncEpisodeCanvasBodyToAnalysis(key, bodyText)
  }
  return next
}

/** 画布剧本正文 → Agent 大纲对应分集（按集顺序对齐） */
export async function syncEpisodeCanvasBodyToAnalysis(
  key: EpisodeCanvasKey,
  bodyText: string,
): Promise<void> {
  const analysis = await scriptAnalysisService.getAnalysis(key.projectId)
  if (!analysis?.episodes.length) return

  const ws = await projectsService.getWorkspace(key.projectId)
  const episodes = ws.nodes.filter((n) => n.type === 'episode')
  const index = episodes.findIndex((e) => e.id === key.episodeId)
  if (index < 0 || !analysis.episodes[index]) return

  const plain = plainFromHtml(bodyText).replace(/\r\n/g, '\n')
  if ((analysis.episodes[index]!.body ?? '').replace(/\r\n/g, '\n') === plain) return

  const nextEpisodes = analysis.episodes.map((ep, i) =>
    i === index ? { ...ep, body: plain } : ep,
  )
  await scriptAnalysisService.saveAnalysis({ ...analysis, episodes: nextEpisodes })
}

/** 从画布主剧本懒建大纲（无分析数据时） */
export async function ensureProjectScriptAnalysis(
  projectId: string,
): Promise<NovelAnalysisResult | null> {
  const existing = await scriptAnalysisService.getAnalysis(projectId)
  if (existing?.episodes.length) return existing

  const ws = await projectsService.getWorkspace(projectId)
  const episodes = ws.nodes.filter((n) => n.type === 'episode').sort((a, b) => a.order - b.order)
  const firstEp = episodes[0]
  if (!firstEp) return existing

  const { scriptNode } = await ensureEpisodeCanvas({
    projectId,
    episodeId: firstEp.id,
  })
  const rawText = plainFromHtml(scriptNode.data.bodyText)
  if (!rawText.trim()) return existing

  const fileName =
    scriptNode.data.scriptSourceFileName?.trim() || scriptNode.data.title?.trim() || 'script'
  const kind = scriptNode.data.scriptSourceKind ?? 'screenplay'

  if (kind === 'novel') {
    return scriptAnalysisService.analyzeNovel({
      projectId,
      rawText,
      fileName,
      episodeCount: scriptNode.data.scriptEpisodeCount ?? 1,
    })
  }
  return scriptAnalysisService.analyzeScreenplay({
    projectId,
    rawText,
    fileName,
  })
}

/**
 * 按大纲分集数量补齐工作区剧集槽位（不重新拉取分析）。
 */
async function alignWorkspaceEpisodesToAnalysis(
  projectId: string,
  analysis: NovelAnalysisResult,
): Promise<ProjectWorkspace> {
  let ws = await projectsService.getWorkspace(projectId)
  const target = analysis.episodes.length
  if (!target) return ws

  let existingCount = ws.nodes.filter((n) => n.type === 'episode').length
  for (let i = existingCount; i < target; i++) {
    const draft = analysis.episodes[i]
    const name = draft?.title?.trim() ?? ''
    await projectsService.addEpisode(projectId, name)
  }

  ws = await projectsService.getWorkspace(projectId)
  const eps = ws.nodes
    .filter((n) => n.type === 'episode')
    .sort((a, b) => a.order - b.order)

  for (let i = 0; i < eps.length && i < analysis.episodes.length; i++) {
    const title = analysis.episodes[i]?.title?.trim()
    const ep = eps[i]!
    if (title && title !== ep.name?.trim()) {
      await projectsService.renameEpisode(projectId, ep.id, title)
    }
  }

  if (analysis.sourceKind === 'novel' || analysis.sourceKind === 'screenplay') {
    await projectsService.updateProject(projectId, {
      episodeCount: target,
      contentSource: analysis.sourceKind,
    })
  } else {
    await projectsService.updateProject(projectId, { episodeCount: target })
  }

  return projectsService.getWorkspace(projectId)
}

/**
 * 工作区剧集槽位与剧本大纲分集对齐（拆了几集就建几集）。
 */
export async function ensureWorkspaceEpisodesMatchAnalysis(
  projectId: string,
): Promise<ProjectWorkspace> {
  const analysis = await ensureProjectScriptAnalysis(projectId)
  if (!analysis?.episodes.length) {
    return projectsService.getWorkspace(projectId)
  }
  return alignWorkspaceEpisodesToAnalysis(projectId, analysis)
}

/**
 * Agent 大纲分集正文 → 各集画布主剧本节点。
 * overwrite=false 时仅填充空节点（用于资产/画布懒同步）。
 */
export async function syncAnalysisEpisodesToCanvas(
  projectId: string,
  analysis: NovelAnalysisResult,
  options?: { title?: string; overwrite?: boolean },
): Promise<void> {
  const ws = await alignWorkspaceEpisodesToAnalysis(projectId, analysis)
  const episodes = ws.nodes.filter((n) => n.type === 'episode')
  if (!episodes.length) return

  const overwrite = options?.overwrite === true
  const sourceKind =
    analysis.sourceKind === 'novel' || analysis.sourceKind === 'screenplay'
      ? analysis.sourceKind
      : undefined
  const fileName = analysis.fileName?.trim() || undefined

  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i]!
    const body = analysis.episodes[i]?.body?.trim() ?? ''
    if (!body) continue

    const key = { projectId, episodeId: ep.id }
    const { scriptNode } = await ensureEpisodeCanvas(key, { title: options?.title })
    const current = plainFromHtml(scriptNode.data.bodyText)
    if (!overwrite && current) continue

    await writeEpisodeScriptBody(key, body, {
      title: options?.title,
      scriptSourceKind: sourceKind,
      scriptSourceFileName: fileName,
      markReady: true,
      syncAnalysis: false,
    })
  }
}

/** 打开单集画布/资产页时：若主剧本为空则从 Agent 大纲回填 */
export async function seedEpisodeScriptFromAnalysis(
  key: EpisodeCanvasKey,
  options?: { title?: string; overwrite?: boolean },
): Promise<boolean> {
  const analysis = await scriptAnalysisService.getAnalysis(key.projectId)
  if (!analysis?.episodes.length) return false

  const { scriptNode } = await ensureEpisodeCanvas(key, { title: options?.title })
  const current = plainFromHtml(scriptNode.data.bodyText)
  if (!options?.overwrite && current) return false

  const ws = await projectsService.getWorkspace(key.projectId)
  const episodes = ws.nodes.filter((n) => n.type === 'episode')
  const index = episodes.findIndex((e) => e.id === key.episodeId)
  if (index < 0) return false

  const body = analysis.episodes[index]?.body?.trim() ?? ''
  if (!body) return false

  const sourceKind =
    analysis.sourceKind === 'novel' || analysis.sourceKind === 'screenplay'
      ? analysis.sourceKind
      : undefined

  await writeEpisodeScriptBody(key, body, {
    title: options?.title,
    scriptSourceKind: sourceKind,
    scriptSourceFileName: analysis.fileName?.trim() || undefined,
    markReady: true,
    syncAnalysis: false,
  })
  return true
}

function categoryOfKind(kind: CanvasNodeKind): EpisodeAssetCategory | null {
  if (
    kind === 'character' ||
    kind === 'scene' ||
    kind === 'prop' ||
    kind === 'image' ||
    kind === 'audio' ||
    kind === 'video'
  ) {
    return kind
  }
  return null
}

function nodeToAssetItem(node: CanvasFlowNode, category: EpisodeAssetCategory): EpisodeAssetItem {
  const cover = node.data.thumbUrl || (category === 'image' ? node.data.mediaUrl : null) || null
  const mediaType =
    category === 'image' || category === 'audio' || category === 'video' ? category : undefined
  return {
    id: node.id,
    name: node.data.title || category,
    category,
    cover,
    badge:
      category === 'video' ? '视频' : category === 'audio' ? '音频' : category === 'image' ? '图片' : undefined,
    lookCount: cover || node.data.mediaUrl ? 1 : 0,
    pendingCount: cover || node.data.mediaUrl ? 0 : 1,
    mediaType,
    src: node.data.mediaUrl ?? null,
  }
}

/** 从画布节点投影资产列表（其他资产 = image / audio / video） */
export function listAssetsFromDoc(doc: CanvasDocument, episodeId: string): EpisodeAssetPack {
  const characters: EpisodeAssetItem[] = []
  const scenes: EpisodeAssetItem[] = []
  const props: EpisodeAssetItem[] = []
  const images: EpisodeAssetItem[] = []
  const audios: EpisodeAssetItem[] = []
  const videos: EpisodeAssetItem[] = []

  for (const node of doc.nodes) {
    const category = categoryOfKind(node.type)
    if (!category) continue
    const item = nodeToAssetItem(node, category)
    if (category === 'character') characters.push(item)
    else if (category === 'scene') scenes.push(item)
    else if (category === 'prop') props.push(item)
    else if (category === 'image') images.push(item)
    else if (category === 'audio') audios.push(item)
    else videos.push(item)
  }

  const script = findPrimaryScriptNode(doc)
  return {
    episodeId,
    title: doc.title || '',
    characters,
    scenes,
    props,
    images,
    audios,
    videos,
    parsedAt: script?.data.scriptAssetStatus === 'ready' ? doc.updatedAt : '',
  }
}

export async function loadEpisodeAssetPack(key: EpisodeCanvasKey): Promise<EpisodeAssetPack> {
  const { doc } = await ensureEpisodeCanvas(key)
  return listAssetsFromDoc(doc, key.episodeId)
}

function connect(
  doc: CanvasDocument,
  source: string,
  target: string,
  sourceHandle = 'out',
  targetHandle = 'ref',
): CanvasDocument {
  const id = `e-${source}-${target}-${sourceHandle}-${targetHandle}`
  if (doc.edges.some((e) => e.id === id)) return doc
  return {
    ...doc,
    edges: [
      ...doc.edges,
      { id, source, target, sourceHandle, targetHandle: targetHandle as 'ref' },
    ],
  }
}

function spawnAssetGraphOntoDoc(
  doc: CanvasDocument,
  sourceId: string,
  response: Awaited<ReturnType<typeof canvasAssetService.decomposeScript>>,
  includeItems: boolean,
): CanvasDocument {
  const source = doc.nodes.find((n) => n.id === sourceId)
  if (!source || source.type !== 'script') return doc

  let next = { ...doc, nodes: [...doc.nodes], edges: [...doc.edges] }
  const categorySize = defaultSizeFor('assetCategory')
  const categoryX = source.position.x + besideOffsetX(source.type, source.data.width) + 80
  const itemX = categoryX + categorySize.width + 180
  let cursorY = source.position.y

  for (const category of response.categories) {
    const items = includeItems ? category.items : []
    const itemStep = 190
    const blockHeight = Math.max(190, items.length * itemStep)
    const categoryNode: CanvasFlowNode = {
      id: uid('assetCategory'),
      type: 'assetCategory',
      position: {
        x: categoryX,
        y: cursorY + (blockHeight - categorySize.height) / 2,
      },
      data: {
        ...createEmptyNodeData('assetCategory', category.label),
        status: 'ready',
        assetCategory: {
          id: category.id,
          label: category.label,
          icon: category.icon,
          defaultNodeKind: category.defaultNodeKind,
          outputNodeKinds: category.outputNodeKinds,
        },
      },
    }
    next.nodes.push(categoryNode)
    next = connect(next, source.id, categoryNode.id)

    items.forEach((item, index) => {
      const kind = item.nodeKind
      const data = {
        ...createEmptyNodeData(kind, item.name),
        title: item.name,
        prompt: item.prompt ?? '',
        mediaUrl: item.mediaUrl,
        thumbUrl: item.thumbUrl,
        ratio: item.ratio,
        styleLabel: item.styleLabel,
      }
      if (!data.mediaUrl && !data.thumbUrl) {
        if (kind === 'character' || kind === 'scene' || kind === 'prop' || kind === 'image') {
          const category =
            kind === 'character'
              ? 'character'
              : kind === 'scene'
                ? 'scene'
                : kind === 'prop'
                  ? 'prop'
                  : undefined
          const { url } = randomCanvasTestImage(category)
          data.mediaUrl = url
          data.thumbUrl = url
        } else if (kind === 'audio') {
          data.thumbUrl =
            'https://images.unsplash.com/photo-1511379938547-c1f69419868d?auto=format&fit=crop&w=600&q=80'
        } else if (kind === 'video') {
          const { url } = randomCanvasTestImage('scene')
          data.thumbUrl = url
          data.mediaUrl =
            'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'
        }
      }
      if (data.mediaUrl || data.thumbUrl) data.status = 'ready'
      const itemNode: CanvasFlowNode = {
        id: uid(kind),
        type: kind,
        position: { x: itemX, y: cursorY + index * itemStep },
        data,
      }
      next.nodes.push(itemNode)
      next = connect(next, categoryNode.id, itemNode.id)
    })
    cursorY += blockHeight + 70
  }

  return { ...next, updatedAt: new Date().toISOString() }
}

function hasAssetNodes(doc: CanvasDocument): boolean {
  return doc.nodes.some((n) => n.type === 'character' || n.type === 'scene' || n.type === 'prop')
}

/**
 * 若尚未拆解资产，则对主 script 跑 AI 拆解并落盘。
 * force=true 时即使已有资产也会再拆（追加图，不清理旧节点）。
 */
export async function ensureEpisodeAssetsDecomposed(
  key: EpisodeCanvasKey,
  options?: { force?: boolean; title?: string },
): Promise<EpisodeAssetPack> {
  const scope = scopeOf(key)
  await seedEpisodeScriptFromAnalysis(key, { title: options?.title })
  let { doc, scriptNode } = await ensureEpisodeCanvas(key, options)

  if (!options?.force && hasAssetNodes(doc)) {
    return listAssetsFromDoc(doc, key.episodeId)
  }

  const plain = plainFromHtml(scriptNode.data.bodyText)
  if (!plain && !API_CONFIG.useMock) {
    return listAssetsFromDoc(doc, key.episodeId)
  }

  // 标记 running
  doc = {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === scriptNode.id
        ? {
            ...n,
            data: { ...n.data, scriptAssetStatus: 'running' as const, errorMessage: undefined },
          }
        : n,
    ),
    updatedAt: new Date().toISOString(),
  }
  await canvasService.save(doc, scope)

  try {
    const response = await canvasAssetService.decomposeScript(plain)
    doc = spawnAssetGraphOntoDoc(doc, scriptNode.id, response, true)
    doc = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === scriptNode.id
          ? { ...n, data: { ...n.data, scriptAssetStatus: 'ready' as const } }
          : n,
      ),
      updatedAt: new Date().toISOString(),
    }
    await canvasService.save(doc, scope)
  } catch (error) {
    doc = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === scriptNode.id
          ? {
              ...n,
              data: {
                ...n.data,
                scriptAssetStatus: 'error' as const,
                errorMessage: error instanceof Error ? error.message : 'asset decompose failed',
              },
            }
          : n,
      ),
      updatedAt: new Date().toISOString(),
    }
    await canvasService.save(doc, scope)
    throw error
  }

  return listAssetsFromDoc(doc, key.episodeId)
}

/**
 * 首页媒体入口：画布只放 image / video / audio，不自动附带剧本节点。
 */
export async function createEpisodeSoloMediaNode(
  key: EpisodeCanvasKey,
  kind: Extract<EpisodeAssetCategory, 'image' | 'video' | 'audio'>,
  options?: { name?: string; prompt?: string },
): Promise<string> {
  const scope = scopeOf(key)
  let doc = await canvasService.getOrCreate(scope)
  const title =
    options?.name?.trim() ||
    (kind === 'image' ? '新图片' : kind === 'audio' ? '新音频' : '新视频')
  const prompt = options?.prompt?.trim()
  const node: CanvasFlowNode = {
    id: uid(kind),
    type: kind,
    position: { x: 280, y: 180 },
    data: {
      ...createEmptyNodeData(kind, title),
      title,
      ...(prompt ? { prompt } : {}),
    },
  }
  doc = {
    ...doc,
    nodes: [...doc.nodes, node],
    updatedAt: new Date().toISOString(),
  }
  await canvasService.save(doc, scope)
  return node.id
}

/** 在对应分类下新建空资产节点，返回 nodeId */
export async function createEpisodeAssetNode(
  key: EpisodeCanvasKey,
  category: EpisodeAssetCategory,
  name?: string,
): Promise<string> {
  const scope = scopeOf(key)
  let { doc } = await ensureEpisodeCanvas(key)
  const kind: CanvasNodeKind = category
  const defaultTitle =
    category === 'character'
      ? '新角色'
      : category === 'scene'
        ? '新场景'
        : category === 'prop'
          ? '新道具'
          : category === 'image'
            ? '新图片'
            : category === 'audio'
              ? '新音频'
              : '新视频'
  const title = name || defaultTitle
  const script = findPrimaryScriptNode(doc)
  const hubId =
    category === 'image' || category === 'audio' || category === 'video' ? 'other' : category
  const categoryHub = doc.nodes.find(
    (n) => n.type === 'assetCategory' && n.data.assetCategory?.id === hubId,
  )
  const anchor = categoryHub || script
  const node: CanvasFlowNode = {
    id: uid(kind),
    type: kind,
    position: {
      x: (anchor?.position.x ?? 400) + (categoryHub ? 280 : 500),
      y: (anchor?.position.y ?? 160) + 40,
    },
    data: createEmptyNodeData(kind, title),
  }
  doc = {
    ...doc,
    nodes: [...doc.nodes, node],
    updatedAt: new Date().toISOString(),
  }
  if (categoryHub) {
    doc = connect(doc, categoryHub.id, node.id)
  } else if (script) {
    doc = connect(doc, script.id, node.id)
  }
  await canvasService.save(doc, scope)
  return node.id
}
