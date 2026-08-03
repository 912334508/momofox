export type InpaintTool = 'brush' | 'eraser'

export interface ImageInpaintPayload {
  nodeId: string
  sourceImageUrl: string
  maskDataUrl: string
  prompt: string
  model: string
  resolution: string
  referenceImageUrl?: string
}

export const INPAINT_RESOLUTIONS = ['1K', '2K', '4K'] as const

export const INPAINT_CREDIT_COST: Record<(typeof INPAINT_RESOLUTIONS)[number], number> = {
  '1K': 14,
  '2K': 22,
  '4K': 38,
}
