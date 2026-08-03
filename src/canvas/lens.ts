/** 图片节点 · 镜头调节参数（后续提交给多角度图像模型） */

export type LensShotSize = 'closeup' | 'mediumClose' | 'medium' | 'full' | 'long'

export interface ImageLensParams {
  /** 水平环绕角，度：-180～180 */
  horizontal: number
  /** 垂直环绕角，度：-180～180 */
  vertical: number
  shotSize: LensShotSize
  promptEnabled: boolean
  prompt: string
}

export interface ImageLensPayload {
  nodeId: string
  sourceImageUrl: string
  lens: ImageLensParams
}

export interface LensDirection {
  x: number
  y: number
  z: number
}

export const LENS_ANGLE_MIN = -180
export const LENS_ANGLE_MAX = 180
export const LENS_CREDIT_COST = 3
export const LENS_SHOT_SIZES: LensShotSize[] = [
  'closeup',
  'mediumClose',
  'medium',
  'full',
  'long',
]

export const DEFAULT_LENS_PARAMS: ImageLensParams = {
  horizontal: 0,
  vertical: 0,
  shotSize: 'medium',
  promptEnabled: true,
  prompt: '',
}

export function normalizeLensAngle(deg: number): number {
  let n = ((deg + 180) % 360 + 360) % 360 - 180
  if (Math.abs(n + 180) < 1e-8) n = 180
  if (Math.abs(n) < 1e-8) n = 0
  return n
}

/**
 * 两个环绕角生成相机方位。
 * 垂直允许完整一周，因此 135° 会越过顶部进入主体后上方。
 */
export function lensAnglesToDirection(horizontal: number, vertical: number): LensDirection {
  const h = (normalizeLensAngle(horizontal) * Math.PI) / 180
  const v = (normalizeLensAngle(vertical) * Math.PI) / 180
  return {
    x: Math.sin(h) * Math.cos(v),
    y: -Math.sin(v),
    z: Math.cos(h) * Math.cos(v),
  }
}

/** 透视投影到镜头球 UI；后方相机缩小并落在主体后层。 */
export function projectLensPoint(horizontal: number, vertical: number) {
  const { x, y, z } = lensAnglesToDirection(horizontal, vertical)
  const cameraDistance = 2.35
  const perspective = cameraDistance / (cameraDistance - z)
  let screenX = x * perspective
  let screenY = y * perspective
  const radius = Math.hypot(screenX, screenY)
  if (radius > 0.9) {
    screenX = (screenX / radius) * 0.9
    screenY = (screenY / radius) * 0.9
  }
  return {
    x: screenX,
    y: screenY,
    z,
    behind: z < -0.001,
    scale: 0.62 + 0.38 * ((z + 1) / 2),
  }
}
