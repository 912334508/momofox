/**
 * 人像质感 · 预设与分辨率（研发阶段本地配置）
 */

export type PortraitPresetId =
  | 'natural'
  | 'clear'
  | 'matte'
  | 'cream'
  | 'grain'
  | 'gritty'

export type PortraitIntensity = 'light' | 'standard' | 'strong'
export type PortraitResolution = '1K' | '2K' | '4K'

export interface PortraitPreset {
  id: PortraitPresetId
  /** i18n: canvas.characterPortrait.presets.{id}.title / desc */
  nameKey: PortraitPresetId
}

export const PORTRAIT_PRESETS: readonly PortraitPreset[] = [
  { id: 'natural', nameKey: 'natural' },
  { id: 'clear', nameKey: 'clear' },
  { id: 'matte', nameKey: 'matte' },
  { id: 'cream', nameKey: 'cream' },
  { id: 'grain', nameKey: 'grain' },
  { id: 'gritty', nameKey: 'gritty' },
]

export const PORTRAIT_INTENSITIES: readonly PortraitIntensity[] = [
  'light',
  'standard',
  'strong',
]

export const PORTRAIT_RESOLUTIONS: readonly PortraitResolution[] = ['1K', '2K', '4K']

export const PORTRAIT_CREDIT_BY_RESOLUTION: Record<PortraitResolution, number> = {
  '1K': 9,
  '2K': 19,
  '4K': 39,
}

export interface PortraitGeneratePayload {
  presetId: PortraitPresetId
  intensity: PortraitIntensity
  resolution: PortraitResolution
  creditCost: number
}

const RESULT_PARAMS = 'auto=format&fit=crop&w=1200&h=1500&q=80'

const PORTRAIT_RESULT_IMAGES = [
  `https://images.unsplash.com/photo-1544005313-94ddf0286df2?${RESULT_PARAMS}`,
  `https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?${RESULT_PARAMS}`,
  `https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?${RESULT_PARAMS}`,
  `https://images.unsplash.com/photo-1524504388940-b1c1722653e1?${RESULT_PARAMS}`,
] as const

export function randomPortraitResultImage(excludeUrl?: string): string {
  const candidates = excludeUrl
    ? PORTRAIT_RESULT_IMAGES.filter((url) => url !== excludeUrl)
    : [...PORTRAIT_RESULT_IMAGES]
  const pool = candidates.length ? candidates : PORTRAIT_RESULT_IMAGES
  return pool[Math.floor(Math.random() * pool.length)]!
}
