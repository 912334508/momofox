import type { Ref } from 'vue'
import type {
  CanvasIncomingRef,
  CanvasNodeData,
  CanvasNodeKind,
} from '@/types/canvas'
import type { CanvasPortSide } from '@/canvas/registry'

/**
 * 画布桥：节点卡片 / 操作栏 / 编辑栏共用。
 * 各 kind 面板通过 inject 读写文档，禁止把业务逻辑堆进 CanvasBoard。
 */
export interface FfCanvasBridge {
  selectedNodeId: Ref<string | null>
  onSelect: (nodeId: string) => void
  onDelete: (nodeId: string) => void
  onUpdateData: (nodeId: string, patch: Partial<CanvasNodeData>, persist?: boolean) => void
  /** 对当前选中节点执行 Engine 生成 */
  onGenerate: () => void | Promise<void>
  getIncomingRefs: (nodeId: string) => CanvasIncomingRef[]
  removeIncomingRef: (edgeId: string) => void
  /** 注册表端口动作；点击 + 与拖线到空白统一调用 */
  onPortAction?: (nodeId: string, side: CanvasPortSide, actionId: string) => void | Promise<void>
  addPortNode?: (
    nodeId: string,
    side: CanvasPortSide,
    kind: CanvasNodeKind,
    at?: { x: number; y: number },
    dataPatch?: Partial<CanvasNodeData>,
  ) => void
  onExpand?: (nodeId: string, side: 'left' | 'right') => void
  onPortDragStart?: (
    nodeId: string,
    side: CanvasPortSide,
    clientX: number,
    clientY: number,
  ) => void
  onPortDragEnd?: (
    nodeId: string,
    side: CanvasPortSide,
    clientX: number,
    clientY: number,
    dragged: boolean,
  ) => void
}

export const FF_CANVAS_KEY = 'ffCanvas'
