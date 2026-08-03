import { dataToConfig } from '@/canvas/workflow/serialize'
import { executeImage } from '@/canvas/engine/executors/image'
import { executeText } from '@/canvas/engine/executors/text'
import {
  executeAudio,
  executePlaceholder,
  executeVideo,
} from '@/canvas/engine/executors/media'
import type { EngineRunContext, EngineRunResult, NodeExecutor } from '@/canvas/engine/types'
import type { CanvasFlowNode, CanvasIncomingRef } from '@/types/canvas'

const EXECUTORS: Record<string, NodeExecutor> = {
  image: executeImage,
  prop: executeImage,
  text: executeText,
  video: executeVideo,
  audio: executeAudio,
  character: executePlaceholder,
  scene: executePlaceholder,
  director3d: executePlaceholder,
}

/**
 * 收集当前节点 config + 上游 inputs → 分派 Executor → 返回写回 patch。
 * 调用方负责：status=running、应用 patch、persist。
 */
export async function runNode(
  node: CanvasFlowNode,
  incoming: CanvasIncomingRef[],
): Promise<EngineRunResult> {
  const config = dataToConfig(node.type, node.data)
  const ctx: EngineRunContext = { node, config, incoming }
  const exec = EXECUTORS[node.type]
  if (!exec) {
    throw new Error(`No executor for kind: ${node.type}`)
  }
  return exec(ctx)
}
