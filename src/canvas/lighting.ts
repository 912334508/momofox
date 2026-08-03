/** 图片节点 · 打光参数（对齐小云雀调度值约定） */

export type LightingAzimuth = 'left' | 'top' | 'right' | 'front' | 'bottom' | 'back'
export type LightingAnchorId =
  | LightingAzimuth
  | 'frontLeft'
  | 'frontRight'
  | 'backLeft'
  | 'backRight'
  | 'topFront'
  | 'topBack'
  | 'topLeft'
  | 'topRight'
  | 'topFrontLeft'
  | 'topFrontRight'
  | 'topBackLeft'
  | 'topBackRight'
  | 'bottomFront'
  | 'bottomBack'
  | 'bottomLeft'
  | 'bottomRight'
  | 'bottomFrontLeft'
  | 'bottomFrontRight'
  | 'bottomBackLeft'
  | 'bottomBackRight'
export type LightingSoftness = 'soft' | 'hard'
export type LightingColorTemp = 'warm' | 'neutral' | 'cool'

export interface ImageLightingParams {
  /** 水平角，度：-180～180（左负右正；0=前，±90=左/右，180=后） */
  horizontal: number
  /** 垂直角，度：-90～90（上正下负；0=水平，90=顶，-90=底） */
  vertical: number
  /** 快捷方位（与角度联动；自由拖拽时可能为 null） */
  azimuth: LightingAzimuth | null
  /** 亮度 25 / 50 / 75 / 100 */
  brightness: number
  softness: LightingSoftness
  colorTemp: LightingColorTemp
  /** 色温（Kelvin） */
  colorTemperature: number
  promptEnabled: boolean
  prompt: string
}

export interface ImageLightingPayload {
  nodeId: string
  sourceImageUrl: string
  lighting: ImageLightingParams
}

export interface LightingDirection {
  x: number
  y: number
  z: number
}

export const LIGHTING_BRIGHTNESS_STEPS = [25, 50, 75, 100] as const
export const LIGHTING_CREDIT_COST = 1
export const LIGHTING_TEMPERATURE_MIN = 2700
export const LIGHTING_TEMPERATURE_MAX = 6500
/** 水平角范围（含端点语义：180 表示正后方） */
export const LIGHTING_HORIZONTAL_MIN = -180
export const LIGHTING_HORIZONTAL_MAX = 180
/** 垂直角范围 */
export const LIGHTING_VERTICAL_MIN = -90
export const LIGHTING_VERTICAL_MAX = 90

/** 与小云雀一致的方位预设 */
export const LIGHTING_AZIMUTH_PRESETS: Record<
  LightingAzimuth,
  { horizontal: number; vertical: number }
> = {
  front: { horizontal: 0, vertical: 0 },
  left: { horizontal: -90, vertical: 0 },
  right: { horizontal: 90, vertical: 0 },
  back: { horizontal: 180, vertical: 0 },
  top: { horizontal: 0, vertical: 90 },
  bottom: { horizontal: 0, vertical: -90 },
}

/**
 * 26 个标准灯位：三轴方向取 -1 / 0 / 1，去掉中心点。
 * 即 6 个轴向点 + 12 个边线 45° 点 + 8 个空间对角点。
 */
export const LIGHTING_ANCHORS: ReadonlyArray<{
  id: LightingAnchorId
  horizontal: number
  vertical: number
}> = [
  { id: 'front', horizontal: 0, vertical: 0 },
  { id: 'frontLeft', horizontal: -45, vertical: 0 },
  { id: 'frontRight', horizontal: 45, vertical: 0 },
  { id: 'left', horizontal: -90, vertical: 0 },
  { id: 'right', horizontal: 90, vertical: 0 },
  { id: 'backLeft', horizontal: -135, vertical: 0 },
  { id: 'backRight', horizontal: 135, vertical: 0 },
  { id: 'back', horizontal: 180, vertical: 0 },
  { id: 'top', horizontal: 0, vertical: 90 },
  { id: 'bottom', horizontal: 0, vertical: -90 },
  { id: 'topFront', horizontal: 0, vertical: 45 },
  { id: 'topBack', horizontal: 180, vertical: 45 },
  { id: 'topLeft', horizontal: -90, vertical: 45 },
  { id: 'topRight', horizontal: 90, vertical: 45 },
  { id: 'topFrontLeft', horizontal: -45, vertical: 45 },
  { id: 'topFrontRight', horizontal: 45, vertical: 45 },
  { id: 'topBackLeft', horizontal: -135, vertical: 45 },
  { id: 'topBackRight', horizontal: 135, vertical: 45 },
  { id: 'bottomFront', horizontal: 0, vertical: -45 },
  { id: 'bottomBack', horizontal: 180, vertical: -45 },
  { id: 'bottomLeft', horizontal: -90, vertical: -45 },
  { id: 'bottomRight', horizontal: 90, vertical: -45 },
  { id: 'bottomFrontLeft', horizontal: -45, vertical: -45 },
  { id: 'bottomFrontRight', horizontal: 45, vertical: -45 },
  { id: 'bottomBackLeft', horizontal: -135, vertical: -45 },
  { id: 'bottomBackRight', horizontal: 135, vertical: -45 },
] as const

export const DEFAULT_LIGHTING_PARAMS: ImageLightingParams = {
  horizontal: 0,
  vertical: 0,
  azimuth: 'front',
  brightness: 50,
  softness: 'soft',
  colorTemp: 'neutral',
  colorTemperature: 5600,
  promptEnabled: true,
  prompt: '',
}

/** 水平角归一化到 (-180, 180] */
export function normalizeHorizontal(deg: number): number {
  let n = ((deg + 180) % 360 + 360) % 360 - 180
  if (Math.abs(n + 180) < 1e-8) n = 180
  if (Math.abs(n) < 1e-8) n = 0
  return n
}

/** 垂直角钳制到 [-90, 90] */
export function clampVertical(deg: number): number {
  const n = Math.min(LIGHTING_VERTICAL_MAX, Math.max(LIGHTING_VERTICAL_MIN, deg))
  return Math.abs(n) < 1e-8 ? 0 : n
}

export function anglesToDirection(horizontal: number, vertical: number): LightingDirection {
  const h = (normalizeHorizontal(horizontal) * Math.PI) / 180
  const v = (clampVertical(vertical) * Math.PI) / 180
  return {
    x: Math.sin(h) * Math.cos(v),
    y: -Math.sin(v),
    z: Math.cos(h) * Math.cos(v),
  }
}

export function directionToAngles(dir: LightingDirection): {
  horizontal: number
  vertical: number
} {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1
  const x = dir.x / len
  const y = dir.y / len
  const z = dir.z / len
  const horizontal = normalizeHorizontal((Math.atan2(x, z) * 180) / Math.PI)
  const vertical = clampVertical((Math.asin(Math.min(1, Math.max(-1, -y))) * 180) / Math.PI)
  return { horizontal, vertical }
}

export function matchLightingAzimuth(
  horizontal: number,
  vertical: number,
): LightingAzimuth | null {
  const h = normalizeHorizontal(horizontal)
  const v = clampVertical(vertical)
  for (const [id, preset] of Object.entries(LIGHTING_AZIMUTH_PRESETS) as [
    LightingAzimuth,
    { horizontal: number; vertical: number },
  ][]) {
    if (Math.abs(preset.horizontal - h) < 0.01 && Math.abs(preset.vertical - v) < 0.01) {
      return id
    }
  }
  return null
}

/** 按球面夹角寻找最近灯位，避免透视投影导致背面吸附错误。 */
export function nearestLightingAnchor(
  direction: LightingDirection,
): (typeof LIGHTING_ANCHORS)[number] {
  const len = Math.hypot(direction.x, direction.y, direction.z) || 1
  const current = {
    x: direction.x / len,
    y: direction.y / len,
    z: direction.z / len,
  }
  let nearest = LIGHTING_ANCHORS[0]
  let bestDot = -Infinity
  for (const anchor of LIGHTING_ANCHORS) {
    const candidate = anglesToDirection(anchor.horizontal, anchor.vertical)
    const dot =
      current.x * candidate.x + current.y * candidate.y + current.z * candidate.z
    if (dot > bestDot) {
      bestDot = dot
      nearest = anchor
    }
  }
  return nearest
}

/**
 * 球面角 → 正面平视布局。
 * 不旋转相机、不做透视缩放；用前/中/后三层半径表达纵深。
 */
export function anglesToSpherePoint(horizontal: number, vertical: number) {
  const { x, y, z } = anglesToDirection(horizontal, vertical)
  const depthRadius = 0.88 + z * 0.08
  let sx = x * depthRadius
  let sy = y * depthRadius
  // 正前/正后都位于视轴中心，轻微上下错开以同时显示两个锚点。
  if (Math.hypot(x, y) < 0.001) sy = z >= 0 ? -0.055 : 0.055
  const r = Math.hypot(sx, sy)
  if (r > 0.94) {
    sx = (sx / r) * 0.94
    sy = (sy / r) * 0.94
  }
  return {
    x: sx,
    y: sy,
    z,
    behind: z < -0.001,
    size: 0.78,
  }
}

/**
 * 连续轨道旋转：拖拽方向只决定旋转方向，不因前/后半球改变。
 * dx / dy 为相对球半径的归一化位移。
 */
export function orbitLightingDirection(
  dir: LightingDirection,
  dx: number,
  dy: number,
): LightingDirection {
  const { x, y, z } = dir
  // 约 240°/球直径，兼顾连续旋转速度与细调手感。
  const radiansPerRadius = Math.PI * 0.67
  const yaw = dx * radiansPerRadius
  const pitch = -dy * radiansPerRadius
  const cosY = Math.cos(yaw)
  const sinY = Math.sin(yaw)
  const x1 = x * cosY + z * sinY
  const z1 = -x * sinY + z * cosY
  const y1 = y

  const cosX = Math.cos(pitch)
  const sinX = Math.sin(pitch)
  const y2 = y1 * cosX - z1 * sinX
  const z2 = y1 * sinX + z1 * cosX
  const x2 = x1

  const len = Math.hypot(x2, y2, z2) || 1
  return { x: x2 / len, y: y2 / len, z: z2 / len }
}
