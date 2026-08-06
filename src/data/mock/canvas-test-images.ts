export type CanvasTestImageCategory = 'character' | 'prop' | 'scene'

export interface CanvasTestImage {
  id: string
  category: CanvasTestImageCategory
  url: string
}

const UNSPLASH_PARAMS = 'auto=format&fit=crop&w=1200&h=1200&q=80'

/** 研发阶段固定测试图：每类 3 张，使用固定 Unsplash 资源避免随机源失效。 */
export const CANVAS_TEST_IMAGES: Record<CanvasTestImageCategory, readonly CanvasTestImage[]> = {
  character: [
    {
      id: 'character-portrait-1',
      category: 'character',
      url: `https://images.unsplash.com/photo-1500648767791-00dcc994a43e?${UNSPLASH_PARAMS}`,
    },
    {
      id: 'character-portrait-2',
      category: 'character',
      url: `https://images.unsplash.com/photo-1494790108377-be9c29b29330?${UNSPLASH_PARAMS}`,
    },
    {
      id: 'character-portrait-3',
      category: 'character',
      url: `https://images.unsplash.com/photo-1531123897727-8f129e1688ce?${UNSPLASH_PARAMS}`,
    },
  ],
  prop: [
    {
      id: 'prop-watch',
      category: 'prop',
      url: `https://images.unsplash.com/photo-1523275335684-37898b6baf30?${UNSPLASH_PARAMS}`,
    },
    {
      id: 'prop-shoe',
      category: 'prop',
      url: `https://images.unsplash.com/photo-1542291026-7eec264c27ff?${UNSPLASH_PARAMS}`,
    },
    {
      id: 'prop-camera',
      category: 'prop',
      url: `https://images.unsplash.com/photo-1516035069371-29a1b244cc32?${UNSPLASH_PARAMS}`,
    },
  ],
  scene: [
    {
      id: 'scene-mountains',
      category: 'scene',
      url: `https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?${UNSPLASH_PARAMS}`,
    },
    {
      id: 'scene-field',
      category: 'scene',
      url: `https://images.unsplash.com/photo-1472214103451-9374bd1c798e?${UNSPLASH_PARAMS}`,
    },
    {
      id: 'scene-city',
      category: 'scene',
      url: `https://images.unsplash.com/photo-1519501025264-65ba15a82390?${UNSPLASH_PARAMS}`,
    },
  ],
}

const ALL_CANVAS_TEST_IMAGES = Object.values(CANVAS_TEST_IMAGES).flat()

export function randomCanvasTestImage(
  category?: CanvasTestImageCategory,
  excludeUrl?: string,
): CanvasTestImage {
  const pool = category ? CANVAS_TEST_IMAGES[category] : ALL_CANVAS_TEST_IMAGES
  const candidates = excludeUrl ? pool.filter((image) => image.url !== excludeUrl) : pool
  const available = candidates.length ? candidates : pool
  return available[Math.floor(Math.random() * available.length)]!
}
