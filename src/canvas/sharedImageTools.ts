/** 图片 / 道具 / 角色 / 场景共用的媒体编辑工具 id */
export const SHARED_IMAGE_TOOL_IDS = [
  'panorama',
  'upscale',
  'crop',
  'rotate',
  'analyze',
  'cutout',
  'outpaint',
] as const

export type SharedImageToolId = (typeof SHARED_IMAGE_TOOL_IDS)[number]

/** 图片 / 道具完整工具栏（与 UI 一致） */
export const SHARED_MEDIA_TOOLBAR_ITEMS = [
  { id: 'panorama' as const, icon: 'panorama', badge: true },
  { id: 'lighting' as const, icon: 'lamp' },
  { id: 'lens' as const, icon: 'cameraLens' },
  { id: 'upscale' as const, icon: 'sparkle', badge: true },
  { id: 'inpaint' as const, icon: 'inpaint' },
  { id: 'crop' as const, icon: 'crop' },
  { id: 'rotate' as const, icon: 'rotate' },
]

/** 场景工具栏：全景 + 超分/裁剪/旋转 */
export const SHARED_SCENE_TOOLBAR_ITEMS = [
  { id: 'panorama' as const, icon: 'panorama', badge: true },
  { id: 'upscale' as const, icon: 'sparkle', badge: true },
  { id: 'crop' as const, icon: 'crop' },
  { id: 'rotate' as const, icon: 'rotate' },
]

/** @deprecated 使用 SHARED_MEDIA_TOOLBAR_ITEMS 中的子集 */
export const SHARED_IMAGE_TOOLBAR_ITEMS = [
  { id: 'upscale' as const, icon: 'sparkle', badge: true },
  { id: 'crop' as const, icon: 'crop' },
  { id: 'rotate' as const, icon: 'rotate' },
]

export const SHARED_IMAGE_MORE_ITEMS = [
  { id: 'analyze' as const, icon: 'fileText' },
  { id: 'cutout' as const, icon: 'scissors' },
  { id: 'outpaint' as const, icon: 'expand' },
]

/** 角色「更多」：裁剪 / 旋转 + 解析 / 抠图 / 扩图 */
export const SHARED_CHARACTER_MORE_ITEMS = [
  { id: 'crop' as const, icon: 'crop' },
  { id: 'rotate' as const, icon: 'rotate' },
  ...SHARED_IMAGE_MORE_ITEMS,
]

/** 图片 / 道具「更多」菜单（含上传 / 资产库） */
export const SHARED_MEDIA_MORE_ITEMS = [
  ...SHARED_IMAGE_MORE_ITEMS,
  { id: 'upload' as const, icon: 'upload' },
  { id: 'assetLib' as const, icon: 'assets' },
]

export const SHARED_MEDIA_UTIL_ITEMS = [
  { id: 'edit' as const, icon: 'pencil' },
  { id: 'saveAsset' as const, icon: 'folderPlus' },
  { id: 'download' as const, icon: 'download' },
  { id: 'expand' as const, icon: 'expand' },
]

/** 打开共用弹窗时隐藏节点浮层 */
export const SHARED_IMAGE_TOOL_MASKS = [
  '.ff-panorama-mask',
  '.ff-upscale-mask',
  '.ff-crop-mask',
  '.ff-rotate-mask',
  '.ff-analyze-mask',
  '.ff-cutout-mask',
  '.ff-outpaint-mask',
] as const

export const SHARED_MEDIA_TOOL_MASKS = [
  '.ff-image-fs-mask',
  '.ff-inpaint-mask',
  '.ff-lighting-mask',
  '.ff-lens-mask',
  '.ff-pano-fs-mask',
  ...SHARED_IMAGE_TOOL_MASKS,
] as const

/** 兼容场景旧 id panorama720 */
export function normalizeSharedImageToolId(id: string): SharedImageToolId | null {
  const mapped = id === 'panorama720' ? 'panorama' : id
  if ((SHARED_IMAGE_TOOL_IDS as readonly string[]).includes(mapped)) {
    return mapped as SharedImageToolId
  }
  return null
}

export function isSharedImageTool(id: string): id is SharedImageToolId {
  return normalizeSharedImageToolId(id) !== null
}

const MEDIA_NEEDS_IMAGE = new Set([
  'panorama',
  'upscale',
  'inpaint',
  'lighting',
  'lens',
  'crop',
  'rotate',
  'analyze',
  'cutout',
  'outpaint',
])

export function mediaToolNeedsImage(id: string) {
  return MEDIA_NEEDS_IMAGE.has(id)
}
