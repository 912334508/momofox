export type ImageRotateAction =
  | 'left90'
  | 'right90'
  | 'rotate180'
  | 'flipHorizontal'
  | 'flipVertical'

export interface ImageRotatePayload {
  nodeId: string
  sourceImageUrl: string
  /** 正式流程会上传后换成服务器 URL；研发阶段为本地 canvas dataURL */
  rotatedImageUrl: string
  action: ImageRotateAction
}

export const IMAGE_ROTATE_ACTIONS: ImageRotateAction[] = [
  'left90',
  'right90',
  'rotate180',
  'flipHorizontal',
  'flipVertical',
]
