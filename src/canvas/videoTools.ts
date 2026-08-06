/** 视频节点顶部操作栏工具定义（UI 与业务共用 id） */

export const VIDEO_TOOLBAR_ITEMS = [
  { id: 'extractFrame' as const, icon: 'extractFrame' },
  { id: 'hd' as const, icon: 'hd', badge: true },
  { id: 'clip' as const, icon: 'clip' },
  { id: 'audioSplit' as const, icon: 'audioSplit' },
  { id: 'analyze' as const, icon: 'videoAnalyze', badge: true },
  { id: 'reshoot' as const, icon: 'reshoot' },
]

export const VIDEO_MORE_ITEMS = [
  { id: 'capcut' as const, icon: 'externalLink', badge: true },
  { id: 'removeSubtitle' as const, icon: 'subtitle' },
  { id: 'extend' as const, icon: 'extend' },
  { id: 'reverse' as const, icon: 'reverse', badge: true },
  { id: 'speed' as const, icon: 'speed', badge: true },
]

/** 暂隐藏顶部「更多」菜单（剪映/字幕/延长等），需要时改回 true */
export const SHOW_VIDEO_MORE_MENU = false

export const VIDEO_UTIL_ITEMS = [
  { id: 'saveAsset' as const, icon: 'folderPlus' },
  { id: 'download' as const, icon: 'download' },
  { id: 'expand' as const, icon: 'expand' },
]

/** 全屏 / 工具弹窗时隐藏节点浮层 */
export const VIDEO_TOOL_MASKS = [
  '.ff-video-fs-mask',
  '.ff-video-player-mask',
  '.ff-extract-mask',
  '.ff-video-hd-mask',
  '.ff-clip-mask',
  '.ff-audio-split-mask',
  '.ff-video-analyze-mask',
  '.ff-reshoot-mask',
] as const

/** 依赖已有视频素材的工具 */
const NEEDS_VIDEO = new Set<string>([
  'extractFrame',
  'hd',
  'clip',
  'audioSplit',
  'analyze',
  'reshoot',
  'capcut',
  'removeSubtitle',
  'extend',
  'reverse',
  'speed',
])

export function videoToolNeedsMedia(id: string) {
  return NEEDS_VIDEO.has(id)
}

/** 工具栏右侧工具：无视频时禁用下载/全屏 */
export function videoUtilNeedsMedia(id: string) {
  return id === 'download' || id === 'expand'
}
