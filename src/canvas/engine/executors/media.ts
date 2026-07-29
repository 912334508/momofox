import type { AudioNodeConfig, VideoNodeConfig } from '@/canvas/workflow/types'
import type { EngineRunContext, EngineRunResult, NodeExecutor } from '@/canvas/engine/types'

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

export const executeVideo: NodeExecutor = async (
  ctx: EngineRunContext,
): Promise<EngineRunResult> => {
  await delay(900)
  void (ctx.config as VideoNodeConfig)
  const first = ctx.incoming.find((r) => r.handle === 'firstFrame')?.mediaUrl
  return {
    patch: {
      thumbUrl: first,
      mediaUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      status: 'ready',
      errorMessage: undefined,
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
