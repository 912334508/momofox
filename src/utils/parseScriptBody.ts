/** 分集剧本展示行 — 仅在展开时解析，避免一次性打爆 DOM */

export type ScriptLineKind =
  | 'scene'
  | 'setting'
  | 'cast'
  | 'action'
  | 'subtitle'
  | 'dialogue'
  | 'paragraph'

export interface ScriptDisplayLine {
  kind: ScriptLineKind
  text: string
  speaker?: string
  direction?: string
}

const cache = new Map<string, ScriptDisplayLine[]>()
const CACHE_LIMIT = 80

function cacheKey(body: string) {
  return `${body.length}:${body.slice(0, 48)}:${body.slice(-24)}`
}

function remember(key: string, lines: ScriptDisplayLine[]) {
  if (cache.size >= CACHE_LIMIT) {
    const first = cache.keys().next().value
    if (first) cache.delete(first)
  }
  cache.set(key, lines)
}

/**
 * 把分集正文拆成可样式化的行。
 * 规则对齐产品稿：### 场次、出场人物、△ 动作、【字幕】、角色(语气): 对白
 */
export function parseScriptLines(body: string): ScriptDisplayLine[] {
  const text = body.replace(/\r\n/g, '\n').trim()
  if (!text) return []
  const key = cacheKey(text)
  const hit = cache.get(key)
  if (hit) return hit

  const lines: ScriptDisplayLine[] = []
  let afterScene = false

  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) continue

    if (/^#{1,3}\s*/.test(line)) {
      lines.push({ kind: 'scene', text: line.replace(/^#{1,3}\s*/, '') })
      afterScene = true
      continue
    }

    if (/^出场人物[：:]/.test(line)) {
      lines.push({ kind: 'cast', text: line })
      afterScene = false
      continue
    }

    if (/^[△▲]\s*/.test(line)) {
      lines.push({ kind: 'action', text: line.replace(/^[△▲]\s*/, '') })
      afterScene = false
      continue
    }

    if (/^【.+】$/.test(line)) {
      lines.push({ kind: 'subtitle', text: line })
      afterScene = false
      continue
    }

    const withDir = line.match(/^(.+?)\s*[（(](.+?)[）)]\s*[：:]\s*(.+)$/)
    if (withDir) {
      lines.push({
        kind: 'dialogue',
        speaker: withDir[1].trim(),
        direction: withDir[2].trim(),
        text: withDir[3].trim(),
      })
      afterScene = false
      continue
    }

    const plainDlg = line.match(/^([\u4e00-\u9fffA-Za-z]{1,12})\s*[：:]\s*(.+)$/)
    if (plainDlg && !/^出场|字幕|场/.test(plainDlg[1])) {
      lines.push({
        kind: 'dialogue',
        speaker: plainDlg[1].trim(),
        text: plainDlg[2].trim(),
      })
      afterScene = false
      continue
    }

    if (afterScene) {
      lines.push({ kind: 'setting', text: line })
      afterScene = false
      continue
    }

    lines.push({ kind: 'paragraph', text: line })
  }

  remember(key, lines)
  return lines
}

export function clearScriptLineCache() {
  cache.clear()
}
