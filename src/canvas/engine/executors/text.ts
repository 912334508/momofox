import type { TextNodeConfig } from '@/canvas/workflow/types'
import type { EngineRunContext, EngineRunResult, NodeExecutor } from '@/canvas/engine/types'

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

function stripHtml(raw: string) {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export const executeText: NodeExecutor = async (
  ctx: EngineRunContext,
): Promise<EngineRunResult> => {
  await delay(900)
  const config = ctx.config as TextNodeConfig
  const textRefs = ctx.incoming.filter((r) => r.kind === 'text' && (r.bodyText || r.prompt))
  const imageRefs = ctx.incoming.filter(
    (r) => r.kind === 'image' || r.kind === 'prop' || r.mediaUrl,
  )
  const contextBits: string[] = []
  if (textRefs.length) {
    contextBits.push(
      textRefs
        .map((r, i) => `[文本${i + 1}] ${stripHtml(r.bodyText || r.prompt || '')}`)
        .join('\n'),
    )
  }
  if (imageRefs.length) {
    contextBits.push(`（参考图片 ×${imageRefs.length}）`)
  }
  const base =
    config.prompt.trim() ||
    '（AI）夜色渐浓，角色推开木门，风铃轻响——故事从这里开始。'
  return {
    patch: {
      bodyText: contextBits.length ? `${contextBits.join('\n')}\n\n——\n${base}` : base,
      status: 'ready',
      errorMessage: undefined,
    },
  }
}
