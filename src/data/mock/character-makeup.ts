/**
 * 妆容调节 · 研发阶段 mock
 * 正式环境由接口返回分类与示例图列表。
 */

export type MakeupCategoryId = 'modern' | 'costume' | 'story'
export type MakeupResolution = '1K' | '2K' | '4K'

export interface MakeupStyleItem {
  id: string
  category: MakeupCategoryId
  /** i18n key under canvas.characterMakeup.styles.* */
  nameKey: string
  thumbUrl: string
}

const P = 'auto=format&fit=crop&w=400&h=400&q=80'

export const MAKEUP_CATEGORIES: readonly MakeupCategoryId[] = ['modern', 'costume', 'story']

export const MAKEUP_RESOLUTIONS: readonly MakeupResolution[] = ['1K', '2K', '4K']

export const MAKEUP_CREDIT_BY_RESOLUTION: Record<MakeupResolution, number> = {
  '1K': 9,
  '2K': 19,
  '4K': 39,
}

/** mock 示例图：后续替换为接口数据 */
export const MAKEUP_STYLE_MOCKS: readonly MakeupStyleItem[] = [
  // modern
  {
    id: 'commute-nude',
    category: 'modern',
    nameKey: 'commuteNude',
    thumbUrl: `https://images.unsplash.com/photo-1544005313-94ddf0286df2?${P}`,
  },
  {
    id: 'urban-elite',
    category: 'modern',
    nameKey: 'urbanElite',
    thumbUrl: `https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?${P}`,
  },
  {
    id: 'cool-fashion',
    category: 'modern',
    nameKey: 'coolFashion',
    thumbUrl: `https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?${P}`,
  },
  {
    id: 'bright-glam',
    category: 'modern',
    nameKey: 'brightGlam',
    thumbUrl: `https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?${P}`,
  },
  {
    id: 'hk-retro',
    category: 'modern',
    nameKey: 'hkRetro',
    thumbUrl: `https://images.unsplash.com/photo-1524504388940-b1c1722653e1?${P}`,
  },
  {
    id: 'fresh-boy',
    category: 'modern',
    nameKey: 'freshBoy',
    thumbUrl: `https://images.unsplash.com/photo-1500648767791-00dcc994a43e?${P}`,
  },
  {
    id: 'abstinent-ceo',
    category: 'modern',
    nameKey: 'abstinentCeo',
    thumbUrl: `https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?${P}`,
  },
  // costume
  {
    id: 'tang-light',
    category: 'costume',
    nameKey: 'tangLight',
    thumbUrl: `https://images.unsplash.com/photo-1534528741775-53994a69daeb?${P}`,
  },
  {
    id: 'han-elegant',
    category: 'costume',
    nameKey: 'hanElegant',
    thumbUrl: `https://images.unsplash.com/photo-1494790108377-be9c29b29330?${P}`,
  },
  {
    id: 'palace-cold',
    category: 'costume',
    nameKey: 'palaceCold',
    thumbUrl: `https://images.unsplash.com/photo-1531123897727-8f129e1688ce?${P}`,
  },
  {
    id: 'wuxia-hero',
    category: 'costume',
    nameKey: 'wuxiaHero',
    thumbUrl: `https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?${P}`,
  },
  // story
  {
    id: 'campus-crush',
    category: 'story',
    nameKey: 'campusCrush',
    thumbUrl: `https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?${P}`,
  },
  {
    id: 'rainy-night',
    category: 'story',
    nameKey: 'rainyNight',
    thumbUrl: `https://images.unsplash.com/photo-1544005313-94ddf0286df2?${P}`,
  },
  {
    id: 'red-carpet',
    category: 'story',
    nameKey: 'redCarpet',
    thumbUrl: `https://images.unsplash.com/photo-1524504388940-b1c1722653e1?${P}`,
  },
  {
    id: 'cyber-neon',
    category: 'story',
    nameKey: 'cyberNeon',
    thumbUrl: `https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?${P}`,
  },
]

export interface MakeupGeneratePayload {
  category: MakeupCategoryId
  styleId: string
  styleNameKey: string
  /** 自定义妆容本地预览；预设时为示例 thumb */
  referenceUrl: string
  resolution: MakeupResolution
  model: string
  creditCost: number
  custom: boolean
}

export function makeupStylesByCategory(category: MakeupCategoryId): MakeupStyleItem[] {
  return MAKEUP_STYLE_MOCKS.filter((item) => item.category === category)
}

export function randomMakeupResultImage(excludeUrl?: string): string {
  const pool = MAKEUP_STYLE_MOCKS.map((item) => item.thumbUrl.replace('w=400&h=400', 'w=1200&h=1200'))
  const candidates = excludeUrl ? pool.filter((url) => url !== excludeUrl) : pool
  const available = candidates.length ? candidates : pool
  return available[Math.floor(Math.random() * available.length)]!
}
