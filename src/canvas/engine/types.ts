import type { CanvasIncomingRef, CanvasNodeData, CanvasFlowNode } from '@/types/canvas'
import type { WorkflowNodeConfig } from '@/canvas/workflow/types'

/** Engine 执行上下文：当前节点契约 config + 上游边推导的 inputs */
export interface EngineRunContext {
  node: CanvasFlowNode
  config: WorkflowNodeConfig
  incoming: CanvasIncomingRef[]
}

/** 写回运行时 data（再经 serialize 落入 config） */
export interface EngineRunResult {
  patch: Partial<CanvasNodeData>
}

export type NodeExecutor = (ctx: EngineRunContext) => Promise<EngineRunResult>
