import { API_CONFIG, apiRequest, mockDelay } from '../client'
import type { EpisodeScript, ScriptScene, ScriptSourceKind } from '@/types'
import parseResult from '@/data/mock/script-parse-result.json'

export interface ImportScriptInput {
  episodeId: string
  fileName: string
  /** 粘贴正文；有 file 时可由服务端提取，前端可为空 */
  rawText: string
  sourceKind: ScriptSourceKind
  /** 上传文件（正文提取交给后台） */
  file?: File
}

interface ParseResultMock {
  title: string
  scenes: ScriptScene[]
}

/**
 * 剧本导入服务
 * - screenplay：直接规范化为剧本结构；有 file 时正文由服务端提取
 * - novel：模拟 AI 解析（返回固定分场剧本 mock，后续换真实接口）
 */
export const scriptService = {
  async importDocument(input: ImportScriptInput): Promise<EpisodeScript> {
    if (!API_CONFIG.useMock && input.file) {
      const form = new FormData()
      form.append('episodeId', input.episodeId)
      form.append('fileName', input.fileName)
      form.append('sourceKind', input.sourceKind)
      form.append('file', input.file)
      if (input.rawText.trim()) form.append('rawText', input.rawText)
      return apiRequest<EpisodeScript>('/scripts/import', { method: 'POST', body: form })
    }
    if (input.sourceKind === 'novel') {
      return mockDelay(buildParsedNovelScript(input), 1200)
    }
    return mockDelay(normalizeScreenplay(input), 300)
  },

  /** 场次 → 全文（编辑区展示） */
  formatBody(scenes: ScriptScene[]): string {
    return formatScriptBody(scenes)
  },

  /**
   * 全文回写场次结构（进入下一步前同步）
   * @param plainText 用于解析场次的纯文本
   * @param displayBody 编辑区展示内容（可含简单 HTML），缺省则用纯文本
   */
  applyBody(script: EpisodeScript, plainText: string, displayBody?: string): EpisodeScript {
    const text = plainText.replace(/\r\n/g, '\n')
    const normalized = normalizeScreenplay({
      episodeId: script.episodeId,
      fileName: script.fileName,
      rawText: text,
      sourceKind: 'screenplay',
    })
    return {
      ...script,
      bodyText: displayBody ?? text,
      rawText: script.sourceKind === 'novel' ? script.rawText : text,
      scenes: normalized.scenes,
    }
  },
}

export function formatScriptBody(scenes: ScriptScene[]): string {
  return scenes
    .map((s) => {
      const heading = s.heading.replace(/^#+\s*/, '')
      return `### ${heading}\n${s.content.trim()}`
    })
    .join('\n\n')
}

function makeScenesFromBlocks(blocks: string[]): ScriptScene[] {
  return blocks.map((block, i) => {
    const lines = block.split(/\n+/).map((l) => l.trim()).filter(Boolean)
    let heading = lines[0]?.replace(/^#+\s*/, '') || `场次 ${i + 1}`
    let contentStart = 1
    if (!/场|幕|SCENE|INT|EXT|\d/i.test(heading) && lines.length === 1) {
      heading = `第 ${i + 1} 场`
      contentStart = 0
    } else if (!/场|幕|SCENE|INT|EXT|#|\d/i.test(heading)) {
      heading = `第 ${i + 1} 场 · ${heading}`
    }
    const content = lines.slice(contentStart).join('\n') || lines[0] || ''
    return {
      id: `sc_${i + 1}`,
      heading,
      content,
    }
  })
}

/** 已是剧本：按空行 / 场次标记拆分（含 ### 场1-1）；仅文件上传时正文留给服务端 */
function normalizeScreenplay(input: ImportScriptInput): EpisodeScript {
  const text = input.rawText.replace(/\r\n/g, '\n').trim()

  if (!text && input.file) {
    return {
      episodeId: input.episodeId,
      title: input.fileName.replace(/\.(txt|docx)$/i, ''),
      sourceKind: 'screenplay',
      fileName: input.fileName,
      bodyText: '',
      rawText: '',
      scenes: [],
      importedAt: new Date().toISOString(),
    }
  }

  const byMarker = text.split(
    /\n(?=(?:#{1,3}\s*)?(?:场\s*\d+[-\.．]?\d*|第\s*\d+\s*[场幕集]|INT\.|EXT\.|场景\s*\d))/i,
  )
  const blocks =
    byMarker.length > 1
      ? byMarker.map((b) => b.trim()).filter(Boolean)
      : text
          .split(/\n{2,}/)
          .map((b) => b.trim())
          .filter(Boolean)

  const scenes = blocks.length
    ? makeScenesFromBlocks(blocks)
    : [{ id: 'sc_1', heading: '全文', content: text || '（空剧本）' }]

  const bodyText = formatScriptBody(scenes)

  return {
    episodeId: input.episodeId,
    title: input.fileName.replace(/\.(txt|docx)$/i, ''),
    sourceKind: 'screenplay',
    fileName: input.fileName,
    bodyText,
    rawText: text,
    scenes,
    importedAt: new Date().toISOString(),
  }
}

/** 小说/原文：使用模拟解析结果（场1-1 ~ 场1-3） */
function buildParsedNovelScript(input: ImportScriptInput): EpisodeScript {
  const mock = parseResult as ParseResultMock
  const scenes = mock.scenes.map((s) => ({ ...s }))
  const bodyText = formatScriptBody(scenes)

  return {
    episodeId: input.episodeId,
    title: mock.title || input.fileName.replace(/\.(txt|docx)$/i, ''),
    sourceKind: 'novel',
    fileName: input.fileName,
    bodyText,
    rawText: input.rawText.replace(/\r\n/g, '\n').trim(),
    scenes,
    importedAt: new Date().toISOString(),
  }
}

const SCRIPT_CLEARED_KEY = 'filmflow-script-cleared-v1'

function clearedMap(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(SCRIPT_CLEARED_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as Record<string, boolean>
  } catch {
    return {}
  }
}

function episodeClearedKey(projectId: string, episodeId: string) {
  return `${projectId}:${episodeId}`
}

export function isEpisodeScriptCleared(projectId: string, episodeId: string) {
  return !!clearedMap()[episodeClearedKey(projectId, episodeId)]
}

export function markEpisodeScriptCleared(projectId: string, episodeId: string, cleared: boolean) {
  const map = clearedMap()
  const key = episodeClearedKey(projectId, episodeId)
  if (cleared) map[key] = true
  else delete map[key]
  localStorage.setItem(SCRIPT_CLEARED_KEY, JSON.stringify(map))
}
