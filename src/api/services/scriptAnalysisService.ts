import { API_CONFIG, apiRequest, mockDelay } from '../client'
import type {
  AnalyzeNovelInput,
  AnalyzeScreenplayInput,
  NovelAnalysisResult,
  NovelEpisodeDraft,
  NovelScriptSummary,
} from '@/types'
import seed from '@/data/mock/novel-analysis.json'

const STORE_KEY = 'filmflow-novel-analysis-v2'

type Store = Record<string, NovelAnalysisResult | null>

const DEMO_NOVEL_IDS = new Set(['p_wuxia'])

function seedStore(): Store {
  const mock = cloneSeed()
  mock.projectId = 'p_wuxia'
  mock.sourceKind = 'novel'
  return { p_wuxia: mock }
}

function readStore(): Store {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) {
      const seeded = seedStore()
      writeStore(seeded)
      return seeded
    }
    return JSON.parse(raw) as Store
  } catch {
    return {}
  }
}

function writeStore(store: Store) {
  localStorage.setItem(STORE_KEY, JSON.stringify(store))
}

function cloneSeed(): NovelAnalysisResult {
  return structuredClone(seed as NovelAnalysisResult)
}

function emptySummary(episodeCount: number): NovelScriptSummary {
  return {
    episodeCount,
    storyType: '',
    audience: '',
    coreHook: '',
    logline: '',
    characters: [],
    outline: '',
  }
}

function padEpisodes(base: NovelEpisodeDraft[], count: number): NovelEpisodeDraft[] {
  const n = Math.max(1, Math.min(count, 200))
  const next = base.slice(0, n).map((ep, i) => ({ ...ep, index: i + 1 }))
  for (let i = next.length; i < n; i++) {
    next.push({
      id: `ep_na_${Date.now().toString(36)}_${i + 1}`,
      index: i + 1,
      title: '',
      status: 'undecomposed',
      outline: '',
      body: '',
    })
  }
  return next
}

/** 按「第 N 集」等标记拆分；无标记则整篇作为第 1 集 */
function splitScreenplayEpisodes(rawText: string, fileName: string): NovelEpisodeDraft[] {
  const text = rawText.replace(/\r\n/g, '\n').trim()
  if (!text) {
    return [
      {
        id: `ep_sp_${Date.now().toString(36)}`,
        index: 1,
        title: fileName.replace(/\.(txt|docx)$/i, '') || '',
        status: 'ready',
        outline: '',
        body: '',
      },
    ]
  }

  const parts = text.split(/\n(?=(?:#{1,3}\s*)?(?:第\s*\d+\s*集|EP\.?\s*\d+|Episode\s*\d+))/i)
  const blocks = parts.map((b) => b.trim()).filter(Boolean)
  if (blocks.length <= 1) {
    return [
      {
        id: `ep_sp_${Date.now().toString(36)}`,
        index: 1,
        title: fileName.replace(/\.(txt|docx)$/i, '') || '',
        status: 'ready',
        outline: '',
        body: text,
      },
    ]
  }

  return blocks.map((block, i) => {
    const firstLine = block.split('\n')[0]?.replace(/^#+\s*/, '').trim() ?? ''
    const title =
      firstLine.replace(/^(?:第\s*\d+\s*集|EP\.?\s*\d+|Episode\s*\d+)[·.\s：:]*/i, '').trim() ||
      firstLine ||
      ''
    return {
      id: `ep_sp_${Date.now().toString(36)}_${i + 1}`,
      index: i + 1,
      title,
      status: 'ready' as const,
      outline: '',
      body: block,
    }
  })
}

function buildNovelResult(input: AnalyzeNovelInput): NovelAnalysisResult {
  const mock = cloneSeed()
  const episodes = padEpisodes(mock.episodes, input.episodeCount)
  return {
    ...mock,
    id: `na_${Date.now().toString(36)}`,
    projectId: input.projectId,
    status: 'ready',
    sourceKind: 'novel',
    fileName: input.fileName,
    originalText: input.rawText.trim() || mock.originalText,
    summary: {
      ...mock.summary,
      episodeCount: episodes.length,
    },
    episodes,
    createdAt: new Date().toISOString(),
  }
}

function buildScreenplayResult(input: AnalyzeScreenplayInput): NovelAnalysisResult {
  const episodes = splitScreenplayEpisodes(input.rawText, input.fileName)
  // 仅文件、无正文：mock 用种子分集占位（真实环境由后台抽正文后再回写）
  const list =
    episodes.length === 1 && !episodes[0]!.body.trim() && input.file
      ? cloneSeed().episodes.map((ep, i) => ({ ...ep, index: i + 1, status: 'ready' as const }))
      : episodes

  return {
    id: `sp_${Date.now().toString(36)}`,
    projectId: input.projectId,
    status: 'ready',
    sourceKind: 'screenplay',
    fileName: input.fileName,
    originalText: '',
    summary: emptySummary(list.length),
    episodes: list,
    createdAt: new Date().toISOString(),
  }
}

/**
 * 剧本大纲服务
 * - novel：AI 解析摘要 + 分集
 * - screenplay：已有剧本，只落分集（无 AI 摘要）
 */
export const scriptAnalysisService = {
  async getAnalysis(projectId: string): Promise<NovelAnalysisResult | null> {
    if (!API_CONFIG.useMock) {
      return apiRequest<NovelAnalysisResult | null>(`/projects/${projectId}/script-analysis`)
    }
    const store = readStore()
    if (Object.prototype.hasOwnProperty.call(store, projectId)) {
      return mockDelay(store[projectId] ?? null, 40)
    }
    if (DEMO_NOVEL_IDS.has(projectId)) {
      const demo = cloneSeed()
      demo.projectId = projectId
      demo.sourceKind = 'novel'
      return mockDelay(demo, 40)
    }
    return mockDelay(null, 40)
  },

  async analyzeNovel(input: AnalyzeNovelInput): Promise<NovelAnalysisResult> {
    if (!API_CONFIG.useMock) {
      if (input.file) {
        const form = new FormData()
        form.append('projectId', input.projectId)
        form.append('fileName', input.fileName)
        form.append('episodeCount', String(input.episodeCount))
        form.append('sourceKind', 'novel')
        form.append('file', input.file)
        if (input.rawText.trim()) form.append('rawText', input.rawText)
        return apiRequest<NovelAnalysisResult>(`/projects/${input.projectId}/script-analysis`, {
          method: 'POST',
          body: form,
        })
      }
      return apiRequest<NovelAnalysisResult>(`/projects/${input.projectId}/script-analysis`, {
        method: 'POST',
        body: JSON.stringify({ ...input, sourceKind: 'novel' }),
      })
    }
    const result = buildNovelResult(input)
    const store = readStore()
    store[input.projectId] = result
    writeStore(store)
    return mockDelay(result, 900)
  },

  /** 已有剧本导入：不做 AI 摘要，直接分集展示 */
  async analyzeScreenplay(input: AnalyzeScreenplayInput): Promise<NovelAnalysisResult> {
    if (!API_CONFIG.useMock) {
      if (input.file) {
        const form = new FormData()
        form.append('projectId', input.projectId)
        form.append('fileName', input.fileName)
        form.append('sourceKind', 'screenplay')
        form.append('file', input.file)
        if (input.rawText.trim()) form.append('rawText', input.rawText)
        return apiRequest<NovelAnalysisResult>(`/projects/${input.projectId}/script-analysis`, {
          method: 'POST',
          body: form,
        })
      }
      return apiRequest<NovelAnalysisResult>(`/projects/${input.projectId}/script-analysis`, {
        method: 'POST',
        body: JSON.stringify({ ...input, sourceKind: 'screenplay' }),
      })
    }
    const result = buildScreenplayResult(input)
    const store = readStore()
    store[input.projectId] = result
    writeStore(store)
    return mockDelay(result, 400)
  },

  async saveAnalysis(result: NovelAnalysisResult): Promise<NovelAnalysisResult> {
    if (!API_CONFIG.useMock) {
      return apiRequest<NovelAnalysisResult>(`/projects/${result.projectId}/script-analysis`, {
        method: 'PUT',
        body: JSON.stringify(result),
      })
    }
    const store = readStore()
    store[result.projectId] = result
    writeStore(store)
    return mockDelay(result, 80)
  },

  async clearAnalysis(projectId: string): Promise<void> {
    if (!API_CONFIG.useMock) {
      await apiRequest(`/projects/${projectId}/script-analysis`, { method: 'DELETE' })
      return
    }
    const store = readStore()
    store[projectId] = null
    writeStore(store)
    await mockDelay(undefined, 40)
  },
}
