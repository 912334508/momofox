export type ImageCropRatio = 'free' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16'

export interface NormalizedCropRect {
  x: number
  y: number
  width: number
  height: number
}

export interface ImageCropPayload {
  nodeId: string
  sourceImageUrl: string
  croppedImageUrl: string
  ratio: ImageCropRatio
  crop: NormalizedCropRect
}

export const IMAGE_CROP_RATIOS: ImageCropRatio[] = [
  'free',
  '16:9',
  '4:3',
  '1:1',
  '3:4',
  '9:16',
]
