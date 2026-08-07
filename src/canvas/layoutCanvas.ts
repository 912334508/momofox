import dagre from 'dagre'
import type { CanvasFlowEdge, CanvasFlowNode, CanvasNodeKind } from '@/types/canvas'
import { defaultSizeFor } from '@/types/canvas'

export type CanvasLayoutDirection = 'LR' | 'TB'

function nodeSize(node: CanvasFlowNode): { width: number; height: number } {
  const fallback = defaultSizeFor(node.type as CanvasNodeKind)
  return {
    width: Math.max(120, node.data.width ?? fallback.width),
    height: Math.max(80, node.data.height ?? fallback.height),
  }
}

/**
 * 用 dagre 自动排版（Vue Flow 官方示例同款方案，框架本身无内置 layout）。
 * 默认 LR：适合剧本 → 资产分类 → 资产的从左到右阅读流。
 */
export function layoutCanvasNodes(
  nodes: CanvasFlowNode[],
  edges: CanvasFlowEdge[],
  direction: CanvasLayoutDirection = 'LR',
): CanvasFlowNode[] {
  if (!nodes.length) return nodes

  const g = new dagre.graphlib.Graph()
  g.setDefaultEdgeLabel(() => ({}))
  g.setGraph({
    rankdir: direction,
    nodesep: direction === 'LR' ? 56 : 48,
    ranksep: direction === 'LR' ? 120 : 90,
    marginx: 40,
    marginy: 40,
  })

  for (const node of nodes) {
    const { width, height } = nodeSize(node)
    g.setNode(node.id, { width, height })
  }

  const known = new Set(nodes.map((n) => n.id))
  for (const edge of edges) {
    if (!known.has(edge.source) || !known.has(edge.target)) continue
    if (edge.source === edge.target) continue
    g.setEdge(edge.source, edge.target)
  }

  dagre.layout(g)

  return nodes.map((node) => {
    const placed = g.node(node.id)
    if (!placed) return node
    const { width, height } = nodeSize(node)
    // dagre 锚点是中心，Vue Flow 是左上角
    return {
      ...node,
      position: {
        x: placed.x - width / 2,
        y: placed.y - height / 2,
      },
    }
  })
}
