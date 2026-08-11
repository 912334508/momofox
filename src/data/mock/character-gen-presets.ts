/**
 * 角色编辑栏 · 风格 / 模型 / 清晰度+比例 模拟数据
 */

export type CharacterStyleCat = 'all' | 'live' | '2d' | '3d'

export interface CharacterStylePreset {
  id: string
  /** i18n: canvas.characterConsole.stylePresets.{id} */
  cat: Exclude<CharacterStyleCat, 'all'>
  thumb: string
}

const T = 'auto=format&fit=crop&w=400&h=300&q=80'

export const CHARACTER_STYLE_PRESETS: readonly CharacterStylePreset[] = [
  { id: 'dali', cat: '2d', thumb: `https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?${T}` },
  { id: 'stopMotion', cat: '3d', thumb: `https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?${T}` },
  { id: 'inkBw', cat: '2d', thumb: `https://images.unsplash.com/photo-1578301978693-85fa9c0320b9?${T}` },
  { id: 'western3d', cat: '3d', thumb: `https://images.unsplash.com/photo-1633356122544-f134324a6cee?${T}` },
  { id: 'render3dHd', cat: '3d', thumb: `https://images.unsplash.com/photo-1618005198919-d3d4b5a92ead?${T}` },
  { id: 'usComic', cat: '2d', thumb: `https://images.unsplash.com/photo-1612036782180-6f0b6cd846fe?${T}` },
  { id: 'retroPsych', cat: '2d', thumb: `https://images.unsplash.com/photo-1541961017774-22349e4a1262?${T}` },
  { id: 'crayon', cat: '2d', thumb: `https://images.unsplash.com/photo-1513364776144-60967b0f800f?${T}` },
  { id: 'manga2dBw', cat: '2d', thumb: `https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?${T}` },
  { id: 'shonen2d', cat: '2d', thumb: `https://images.unsplash.com/photo-1578632767115-351597cf2477?${T}` },
  { id: 'otomo', cat: '2d', thumb: `https://images.unsplash.com/photo-1563089145-599997674d42?${T}` },
  { id: 'darkImpasto', cat: '2d', thumb: `https://images.unsplash.com/photo-1549490349-8643362247b5?${T}` },
  {
    id: 'tezuka',
    cat: '2d',
    thumb: `https://images.unsplash.com/photo-1578662996442-48f60103fc96?${T}`,
  },
  { id: 'shanghaiAnim', cat: '2d', thumb: `https://images.unsplash.com/photo-1518709268805-4e9042af9f23?${T}` },
  {
    id: 'chineseMyth',
    cat: 'live',
    thumb: `https://images.unsplash.com/photo-1508804185872-d7badad00f7d?${T}`,
  },
  {
    id: 'portraitLive',
    cat: 'live',
    thumb: `https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?${T}`,
  },
  {
    id: 'cinematicLive',
    cat: 'live',
    thumb: `https://images.unsplash.com/photo-1485846234645-a62644f84728?${T}`,
  },
  {
    id: 'sculpt3d',
    cat: '3d',
    thumb: `https://images.unsplash.com/photo-1633356122102-3fe601e05bd2?${T}`,
  },
] as const

export const CHARACTER_STYLE_CATS: readonly CharacterStyleCat[] = [
  'all',
  'live',
  '2d',
  '3d',
] as const

export interface CharacterModelMock {
  id: string
  label: string
  descKey: 'pro' | 'fast' | 'lite'
  vip?: boolean
}

/** 在 registry 模型基础上补描述（弹窗展示用模拟） */
export const CHARACTER_MODEL_META: Record<string, { descKey: CharacterModelMock['descKey']; vip?: boolean }> = {
  char_default: { descKey: 'pro', vip: true },
  seedream: { descKey: 'pro', vip: true },
  anycook: { descKey: 'fast' },
}

export const CHARACTER_RESOLUTIONS = ['1K', '2K', '4K'] as const
export type CharacterResolution = (typeof CHARACTER_RESOLUTIONS)[number]

export interface CharacterRatioOption {
  id: string
  /** 图标形状 */
  shape: 'auto' | 'landscape' | 'ultrawide' | 'portrait' | 'classic' | 'tall' | 'square'
}

export const CHARACTER_RATIO_OPTIONS: readonly CharacterRatioOption[] = [
  { id: 'auto', shape: 'auto' },
  { id: '16:9', shape: 'landscape' },
  { id: '21:9', shape: 'ultrawide' },
  { id: '9:16', shape: 'portrait' },
  { id: '4:3', shape: 'classic' },
  { id: '3:4', shape: 'tall' },
  { id: '1:1', shape: 'square' },
] as const

export function filterCharacterStyles(
  cat: CharacterStyleCat,
  query: string,
  nameOf: (id: string) => string,
): CharacterStylePreset[] {
  const q = query.trim().toLowerCase()
  return CHARACTER_STYLE_PRESETS.filter((s) => {
    if (cat !== 'all' && s.cat !== cat) return false
    if (!q) return true
    return nameOf(s.id).toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
  })
}
