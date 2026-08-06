import type { ImageNodeConfig, PropNodeConfig } from '@/canvas/workflow/types'
import type { EngineRunContext, EngineRunResult, NodeExecutor } from '@/canvas/engine/types'
import { randomCanvasTestImage } from '@/data/mock/canvas-test-images'

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

/**
 * ImageExecutor（mock）：读 Image/Prop config + 上游 refs，返回假图 URL。
 * 真实模型 Adapter 后续再换，不改 runNode 主流程。
 */
export const executeImage: NodeExecutor = async (
  ctx: EngineRunContext,
): Promise<EngineRunResult> => {
  await delay(900)
  const config = ctx.config as ImageNodeConfig | PropNodeConfig
  const refHint = ctx.incoming
    .map((r) => r.mediaUrl || r.prompt || r.title)
    .filter(Boolean)
    .join('|')
  const seedSrc = `${config.prompt}|${config.styleLabel ?? ''}|${config.ratio}|${refHint}`.slice(
    0,
    48,
  )
  const seed = encodeURIComponent(seedSrc || 'filmflow')
  const url =
    config.kind === 'image'
      ? randomCanvasTestImage(undefined, config.mediaUrl).url
      : `https://picsum.photos/seed/${seed}/960/960`
  return {
    patch: {
      mediaUrl: url,
      thumbUrl: url,
      status: 'ready',
      errorMessage: undefined,
    },
  }
}
