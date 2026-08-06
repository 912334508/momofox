export const IMAGE_OUTPAINT_MAX_PX = 4096

export const IMAGE_OUTPAINT_SCALE_PRESETS = [1.5, 2, 3] as const

export type ImageOutpaintRatio =
  | 'original'
  | '16:9'
  | '4:3'
  | '1:1'
  | '3:4'
  | '9:16'

export const IMAGE_OUTPAINT_RATIOS: ImageOutpaintRatio[] = [
  'original',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
]

export type OutpaintHandle = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se'

export interface ImageOutpaintFrame {
  width: number
  height: number
}

export interface ImageOutpaintPayload {
  nodeId: string
  sourceImageUrl: string
  sourceWidth: number
  sourceHeight: number
  frameWidth: number
  frameHeight: number
  ratio: ImageOutpaintRatio
  scaleX: number
  scaleY: number
}

export function outpaintRatioValue(
  ratio: ImageOutpaintRatio,
  sourceWidth: number,
  sourceHeight: number,
): number | null {
  if (ratio === 'original') {
    if (!sourceWidth || !sourceHeight) return null
    return sourceWidth / sourceHeight
  }
  const [w, h] = ratio.split(':').map(Number)
  return w / h
}

/** 能完整包住原图、并尽量贴近目标比例的最小画幅 */
export function minFrameForRatio(
  sourceWidth: number,
  sourceHeight: number,
  aspect: number | null,
): ImageOutpaintFrame {
  if (!aspect || !Number.isFinite(aspect) || aspect <= 0) {
    return { width: sourceWidth, height: sourceHeight }
  }
  const sourceAspect = sourceWidth / sourceHeight
  if (sourceAspect > aspect) {
    const width = sourceWidth
    const height = width / aspect
    return height >= sourceHeight
      ? { width, height }
      : { width: sourceHeight * aspect, height: sourceHeight }
  }
  const height = sourceHeight
  const width = height * aspect
  return width >= sourceWidth
    ? { width, height }
    : { width: sourceWidth, height: sourceWidth / aspect }
}

export function clampOutpaintFrame(
  frame: ImageOutpaintFrame,
  sourceWidth: number,
  sourceHeight: number,
  maxPx = IMAGE_OUTPAINT_MAX_PX,
): ImageOutpaintFrame {
  return {
    width: Math.min(maxPx, Math.max(sourceWidth, Math.round(frame.width))),
    height: Math.min(maxPx, Math.max(sourceHeight, Math.round(frame.height))),
  }
}

export function isOutpaintAtLimit(
  frame: ImageOutpaintFrame,
  maxPx = IMAGE_OUTPAINT_MAX_PX,
): boolean {
  return frame.width >= maxPx || frame.height >= maxPx
}

export function applyOutpaintScale(
  sourceWidth: number,
  sourceHeight: number,
  scale: number,
  ratio: ImageOutpaintRatio,
  maxPx = IMAGE_OUTPAINT_MAX_PX,
): ImageOutpaintFrame {
  const aspect = outpaintRatioValue(ratio, sourceWidth, sourceHeight)
  if (!aspect) {
    return clampOutpaintFrame(
      { width: sourceWidth * scale, height: sourceHeight * scale },
      sourceWidth,
      sourceHeight,
      maxPx,
    )
  }
  const base = minFrameForRatio(sourceWidth, sourceHeight, aspect)
  return clampOutpaintFrame(
    { width: base.width * scale, height: base.height * scale },
    sourceWidth,
    sourceHeight,
    maxPx,
  )
}

export function fitFrameToRatio(
  frame: ImageOutpaintFrame,
  sourceWidth: number,
  sourceHeight: number,
  ratio: ImageOutpaintRatio,
  maxPx = IMAGE_OUTPAINT_MAX_PX,
): ImageOutpaintFrame {
  const aspect = outpaintRatioValue(ratio, sourceWidth, sourceHeight)
  if (!aspect) {
    return clampOutpaintFrame(frame, sourceWidth, sourceHeight, maxPx)
  }
  const area = Math.max(frame.width * frame.height, sourceWidth * sourceHeight)
  let height = Math.sqrt(area / aspect)
  let width = height * aspect
  const min = minFrameForRatio(sourceWidth, sourceHeight, aspect)
  width = Math.max(width, min.width)
  height = Math.max(height, min.height)
  if (width > maxPx || height > maxPx) {
    if (aspect >= 1) {
      width = Math.min(maxPx, Math.max(min.width, sourceWidth))
      height = width / aspect
      if (height > maxPx) {
        height = maxPx
        width = height * aspect
      }
      if (height < sourceHeight) {
        height = Math.min(maxPx, sourceHeight)
        width = Math.min(maxPx, Math.max(sourceWidth, height * aspect))
      }
    } else {
      height = Math.min(maxPx, Math.max(min.height, sourceHeight))
      width = height * aspect
      if (width > maxPx) {
        width = maxPx
        height = width / aspect
      }
      if (width < sourceWidth) {
        width = Math.min(maxPx, sourceWidth)
        height = Math.min(maxPx, Math.max(sourceHeight, width / aspect))
      }
    }
  }
  return clampOutpaintFrame({ width, height }, sourceWidth, sourceHeight, maxPx)
}
