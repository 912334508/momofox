/**
 * 角色工具 · 研发阶段测试图
 * threeView 横构图；closeup 竖构图；expressionGrid 接近方形。
 */
export type CharacterToolId = 'threeView' | 'closeup' | 'expressionGrid'

const LANDSCAPE = 'auto=format&fit=crop&w=1800&h=900&q=80'
const PORTRAIT = 'auto=format&fit=crop&w=900&h=1400&q=80'
const SQUARE = 'auto=format&fit=crop&w=1200&h=1200&q=80'

export const CHARACTER_TOOL_TEST_IMAGES: Record<CharacterToolId, readonly string[]> = {
  threeView: [
    `https://images.unsplash.com/photo-1534528741775-53994a69daeb?${LANDSCAPE}`,
    `https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?${LANDSCAPE}`,
    `https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?${LANDSCAPE}`,
  ],
  closeup: [
    `https://images.unsplash.com/photo-1544005313-94ddf0286df2?${PORTRAIT}`,
    `https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?${PORTRAIT}`,
    `https://images.unsplash.com/photo-1524504388940-b1c1722653e1?${PORTRAIT}`,
  ],
  expressionGrid: [
    `https://images.unsplash.com/photo-1494790108377-be9c29b29330?${SQUARE}`,
    `https://images.unsplash.com/photo-1500648767791-00dcc994a43e?${SQUARE}`,
    `https://images.unsplash.com/photo-1531123897727-8f129e1688ce?${SQUARE}`,
  ],
}

export const CHARACTER_TOOL_RATIO: Record<CharacterToolId, string> = {
  threeView: '16:9',
  closeup: '9:16',
  expressionGrid: '1:1',
}

export function randomCharacterToolImage(
  tool: CharacterToolId,
  excludeUrl?: string,
): string {
  const pool = CHARACTER_TOOL_TEST_IMAGES[tool]
  const candidates = excludeUrl ? pool.filter((url) => url !== excludeUrl) : [...pool]
  const available = candidates.length ? candidates : pool
  return available[Math.floor(Math.random() * available.length)]!
}

/** @deprecated 使用 randomCharacterToolImage('threeView') */
export function randomCharacterThreeViewImage(excludeUrl?: string): string {
  return randomCharacterToolImage('threeView', excludeUrl)
}
