/**
 * 由源节点标题拼结果节点名：`张三-角色三视图`
 * 源标题为空时只返回工具名
 */
export function canvasBranchTitle(sourceTitle: string | undefined | null, toolLabel: string): string {
  const base = (sourceTitle || '').trim()
  const label = (toolLabel || '').trim()
  if (!label) return base
  if (!base) return label
  return `${base}-${label}`
}
