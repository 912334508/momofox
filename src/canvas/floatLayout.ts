/** 画布浮动层约定
 * - 操作栏：模块上方
 * - 模块编辑栏 / 编辑框：模块下方
 */
export const CANVAS_FLOAT_GAP = 16

/** 节点缩放拖拽中：body 上打此 class，浮动栏暂停跟随以免卡顿 */
export const FF_RESIZING_CLASS = 'ff-resizing-node'

/** 模块编辑栏默认 / 极限尺寸（屏幕 px） */
export const EDIT_BAR_DEFAULT_W = 480
export const EDIT_BAR_DEFAULT_H = 88
export const EDIT_BAR_MIN_W = 300
export const EDIT_BAR_MIN_H = 56
export const EDIT_BAR_MAX_W = 960
export const EDIT_BAR_MAX_H = 360

/** 按 kind 覆盖默认编辑栏尺寸（图片栏更宽更高，对齐参考图） */
const EDIT_BAR_KIND_DEFAULTS: Record<string, { width: number; height: number }> = {
  image: { width: 760, height: 112 },
  prop: { width: 760, height: 112 },
  video: { width: 880, height: 128 },
  character: { width: 760, height: 112 },
  scene: { width: 760, height: 112 },
  text: { width: 760, height: 112 },
  script: { width: 760, height: 112 },
  audio: { width: 760, height: 112 },
}

function defaultSizeForKind(kind: string) {
  return EDIT_BAR_KIND_DEFAULTS[kind] ?? {
    width: EDIT_BAR_DEFAULT_W,
    height: EDIT_BAR_DEFAULT_H,
  }
}

function clampNum(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

function sizeKey(kind: string) {
  return `ff-edit-bar-size:${kind}`
}

/** 按节点类型分别记忆编辑栏尺寸，避免互相串扰 */
export function loadEditBarSize(kind: string): { width: number; height: number } {
  const fallback = defaultSizeForKind(kind)
  try {
    const raw = localStorage.getItem(sizeKey(kind))
    // 兼容旧版全局 key，仅迁移一次到当前 kind
    const legacy = !raw ? localStorage.getItem('ff-edit-bar-size') : null
    const src = raw || legacy
    if (!src) return fallback
    const parsed = JSON.parse(src) as { width?: number; height?: number }
    const size = {
      width: clampNum(parsed.width ?? fallback.width, EDIT_BAR_MIN_W, EDIT_BAR_MAX_W),
      height: clampNum(parsed.height ?? fallback.height, EDIT_BAR_MIN_H, EDIT_BAR_MAX_H),
    }
    if (!raw && legacy) saveEditBarSize(kind, size.width, size.height)
    return size
  } catch {
    return fallback
  }
}

export function saveEditBarSize(kind: string, width: number, height: number) {
  try {
    localStorage.setItem(
      sizeKey(kind),
      JSON.stringify({
        width: clampNum(width, EDIT_BAR_MIN_W, EDIT_BAR_MAX_W),
        height: clampNum(height, EDIT_BAR_MIN_H, EDIT_BAR_MAX_H),
      }),
    )
  } catch {
    /* ignore quota */
  }
}
