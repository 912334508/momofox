import type { CanvasNodeData } from '@/types/canvas'

/** 是否应按球面全景查看（生成结果或持久化 styleLabel） */
export function isPanoramaMedia(data: Pick<CanvasNodeData, 'isPanorama' | 'styleLabel' | 'mediaUrl'>) {
  if (data.isPanorama) return true
  if (data.styleLabel === 'panorama720') return true
  return !!data.mediaUrl?.includes('panorama-720')
}
