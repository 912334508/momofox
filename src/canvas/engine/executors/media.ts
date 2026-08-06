import type { AudioNodeConfig, VideoNodeConfig } from '@/canvas/workflow/types'
import type { EngineRunContext, EngineRunResult, NodeExecutor } from '@/canvas/engine/types'
import { randomCanvasTestVideo } from '@/data/mock/canvas-test-videos'

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

export const executeVideo: NodeExecutor = async (
  ctx: EngineRunContext,
): Promise<EngineRunResult> => {
  await delay(900)
  const config = ctx.config as VideoNodeConfig
  const first = ctx.incoming.find((r) => r.handle === 'firstFrame')?.mediaUrl
  const sample = randomCanvasTestVideo(config.mediaUrl)
  return {
    patch: {
      title: config.title || sample.title,
      thumbUrl: first || sample.poster || undefined,
      mediaUrl: sample.url,
      duration: sample.durationSec ?? config.duration,
      status: 'ready',
      errorMessage: undefined,
      /** 无既有来源时标记为「生成」 */
      sourceAction: (ctx.node.data as { sourceAction?: string }).sourceAction || 'generate',
    },
  }
}

export const executeAudio: NodeExecutor = async (
  ctx: EngineRunContext,
): Promise<EngineRunResult> => {
  await delay(900)
  void (ctx.config as AudioNodeConfig)
  return {
    patch: {
      mediaUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
      status: 'ready',
      errorMessage: undefined,
    },
  }
}

export const executePlaceholder: NodeExecutor = async (
  ctx: EngineRunContext,
): Promise<EngineRunResult> => {
  await delay(400)
  const prompt =
    'prompt' in ctx.config ? String(ctx.config.prompt || '').trim() : ''
  return {
    patch: {
      bodyText: prompt || ctx.node.type,
      status: 'ready',
      errorMessage: undefined,
    },
  }
}
