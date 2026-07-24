import { mockDelay } from '../client'
import type { ScriptPolishMessage, ScriptPolishModel } from '@/types'

const MODELS: ScriptPolishModel[] = [
  {
    id: 'filmflow_polish',
    label: 'PicCut AI 润色',
    badge: '推荐',
    badgeTone: 'rec',
    desc: '对白张力、节奏与格式更贴合影视剧本',
  },
  {
    id: 'lingbao_script',
    label: '灵宝剧本',
    desc: '长文本改写与结构化输出更稳',
  },
  {
    id: 'beibao_lite',
    label: '贝宝轻改',
    badge: 'New',
    badgeTone: 'new',
    desc: '轻量快速改写，适合小段对白',
  },
]

function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function polishSnippet(scriptPlain: string, userText: string): string {
  const lines = scriptPlain
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
  const sample = lines.slice(0, 6).join('\n') || '（空剧本，请先粘贴内容）'
  const intent = userText.trim().slice(0, 40) || '整体润色'

  return [
    `### 场1-1 内景 · 咖啡厅 · 日`,
    '',
    '雨声贴着玻璃。阿樱推门进来，肩上还挂着水珠。',
    '',
    '　　阿樱',
    '（压低声音）',
    '　　你还在这儿等我？',
    '',
    '　　阿诚',
    '　　我答应过你。雨停之前，我不走。',
    '',
    '——',
    `（模拟润色 · 针对「${intent}」）`,
    '原文节选参考：',
    sample,
  ].join('\n')
}

/**
 * 剧本 AI 润色服务 — 当前以 mock 回复为主，后续换真实接口
 */
export const scriptPolishService = {
  getModels(): ScriptPolishModel[] {
    return MODELS.map((m) => ({ ...m }))
  },

  async mockReply(params: {
    modelId: string
    userText: string
    scriptPlain: string
  }): Promise<ScriptPolishMessage> {
    const proposal = polishSnippet(params.scriptPlain, params.userText)
    const modelHint =
      MODELS.find((m) => m.id === params.modelId)?.label ?? params.modelId

    return mockDelay(
      {
        id: uid('sp_msg'),
        role: 'assistant' as const,
        content: `已根据当前剧本与你的要求完成润色（${modelHint} · 模拟）。可直接「引用到剧本」替换全文，或继续追问调整语气、节奏、对白。`,
        proposal,
        createdAt: Date.now(),
        status: 'done' as const,
      },
      900 + Math.floor(Math.random() * 500),
    )
  },
}
