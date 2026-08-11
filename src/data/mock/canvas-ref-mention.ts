/**
 * 画布编辑栏 · @ 引用素材弹窗模拟数据
 * scope: 当前画布 / 当前项目 / 资产库
 * category: 角色 / 场景 / 道具 / 其他素材(图片·视频·音频)
 */

export type CanvasMentionScope = 'canvas' | 'project' | 'library'

/** 主分类 */
export type CanvasMentionCategory = 'character' | 'scene' | 'prop' | 'other'

/** 其他素材子类 */
export type CanvasMentionMediaKind = 'image' | 'video' | 'audio'

export interface CanvasMentionAsset {
  id: string
  scope: CanvasMentionScope
  category: CanvasMentionCategory
  /** other 时有效 */
  mediaKind?: CanvasMentionMediaKind
  name: string
  subtitle?: string
  thumb?: string
}

const T = 'auto=format&fit=crop&w=240&h=240&q=80'

function img(id: string) {
  return `https://images.unsplash.com/${id}?${T}`
}

export const CANVAS_MENTION_MOCK: readonly CanvasMentionAsset[] = [
  /* —— 当前画布 —— */
  {
    id: 'cv-char-zs',
    scope: 'canvas',
    category: 'character',
    name: '张三',
    subtitle: '画布角色',
    thumb: img('photo-1500648767791-00dcc994a43e'),
  },
  {
    id: 'cv-char-ls',
    scope: 'canvas',
    category: 'character',
    name: '李四',
    subtitle: '画布角色',
    thumb: img('photo-1494790108377-be9c29b29330'),
  },
  {
    id: 'cv-scene-rain',
    scope: 'canvas',
    category: 'scene',
    name: '雨巷长廊',
    subtitle: '夜景',
    thumb: img('photo-1519681393784-d120267933ba'),
  },
  {
    id: 'cv-prop-sword',
    scope: 'canvas',
    category: 'prop',
    name: '古剑·霜刃',
    subtitle: '近景',
    thumb: img('photo-1523275335684-37898b6baf30'),
  },
  {
    id: 'cv-img-ref1',
    scope: 'canvas',
    category: 'other',
    mediaKind: 'image',
    name: '构图参考A',
    thumb: img('photo-1500530855697-b586d89ba3ee'),
  },
  {
    id: 'cv-vid-cut',
    scope: 'canvas',
    category: 'other',
    mediaKind: 'video',
    name: '镜头素材-01',
    subtitle: '3s · 16:9',
  },
  {
    id: 'cv-aud-amb',
    scope: 'canvas',
    category: 'other',
    mediaKind: 'audio',
    name: '环境音·雨夜',
    subtitle: '12s',
  },

  /* —— 当前项目 —— */
  {
    id: 'pj-char-xh',
    scope: 'project',
    category: 'character',
    name: '萧寒',
    subtitle: '主角 · 基础形象',
    thumb: img('photo-1507003211169-0a1dd7228f2d'),
  },
  {
    id: 'pj-char-sqg',
    scope: 'project',
    category: 'character',
    name: '沈清歌',
    subtitle: '女主 · 行医期',
    thumb: img('photo-1544005313-94ddf0286df2'),
  },
  {
    id: 'pj-char-sifu',
    scope: 'project',
    category: 'character',
    name: '师父',
    subtitle: '配角',
  },
  {
    id: 'pj-scene-stone',
    scope: 'project',
    category: 'scene',
    name: '青石古道',
    subtitle: '雨夜全景',
    thumb: img('photo-1472214103451-9374bd1c798e'),
  },
  {
    id: 'pj-scene-inn',
    scope: 'project',
    category: 'scene',
    name: '客栈内堂',
    subtitle: '暖光',
    thumb: img('photo-1519501025264-65ba15a82390'),
  },
  {
    id: 'pj-prop-lantern',
    scope: 'project',
    category: 'prop',
    name: '油纸灯笼',
    thumb: img('photo-1542291026-7eec264c27ff'),
  },
  {
    id: 'pj-prop-seal',
    scope: 'project',
    category: 'prop',
    name: '玉佩信物',
    thumb: img('photo-1516035069371-29a1b244cc32'),
  },
  {
    id: 'pj-img-mood',
    scope: 'project',
    category: 'other',
    mediaKind: 'image',
    name: '调性板·冷青',
    thumb: img('photo-1464822759023-fed622ff2c3b'),
  },
  {
    id: 'pj-img-poster',
    scope: 'project',
    category: 'other',
    mediaKind: 'image',
    name: '海报草图',
    thumb: img('photo-1485846234645-a62644f84728'),
  },
  {
    id: 'pj-vid-trailer',
    scope: 'project',
    category: 'other',
    mediaKind: 'video',
    name: '预告片粗剪',
    subtitle: '15s',
  },
  {
    id: 'pj-vid-broll',
    scope: 'project',
    category: 'other',
    mediaKind: 'video',
    name: '空镜集-01',
    subtitle: '8s',
  },
  {
    id: 'pj-aud-theme',
    scope: 'project',
    category: 'other',
    mediaKind: 'audio',
    name: '主题曲-demo',
    subtitle: '01:20',
  },
  {
    id: 'pj-aud-fx',
    scope: 'project',
    category: 'other',
    mediaKind: 'audio',
    name: '剑鸣音效包',
  },

  /* —— 资产库 —— */
  {
    id: 'lb-char-arch1',
    scope: 'library',
    category: 'character',
    name: '都市青年-男',
    subtitle: '通用模板',
    thumb: img('photo-1531123897727-8f129e1688ce'),
  },
  {
    id: 'lb-char-arch2',
    scope: 'library',
    category: 'character',
    name: '古装女侠',
    subtitle: '通用模板',
    thumb: img('photo-1529626455594-4ff0802cfb7e'),
  },
  {
    id: 'lb-char-arch3',
    scope: 'library',
    category: 'character',
    name: '反派军官',
    subtitle: '通用模板',
    thumb: img('photo-1506794778202-cad84cf45f1d'),
  },
  {
    id: 'lb-scene-studio',
    scope: 'library',
    category: 'scene',
    name: '摄影棚纯色',
    thumb: img('photo-1497366216548-37526070297c'),
  },
  {
    id: 'lb-scene-sea',
    scope: 'library',
    category: 'scene',
    name: '海岸日落',
    thumb: img('photo-1507525428034-b723cf961d3e'),
  },
  {
    id: 'lb-prop-bag',
    scope: 'library',
    category: 'prop',
    name: '皮质公文包',
    thumb: img('photo-1553062407-98eeb64c6a62'),
  },
  {
    id: 'lb-prop-phone',
    scope: 'library',
    category: 'prop',
    name: '智能手机',
    thumb: img('photo-1511707171634-5f897ff02aa9'),
  },
  {
    id: 'lb-img-texture',
    scope: 'library',
    category: 'other',
    mediaKind: 'image',
    name: '纸张纹理',
    thumb: img('photo-1558591710-4b4a1ae0f04d'),
  },
  {
    id: 'lb-img-sky',
    scope: 'library',
    category: 'other',
    mediaKind: 'image',
    name: '天空 HDR',
    thumb: img('photo-1419242902214-272b3f66ee7a'),
  },
  {
    id: 'lb-vid-stock1',
    scope: 'library',
    category: 'other',
    mediaKind: 'video',
    name: '人群 bustle',
    subtitle: '库存',
  },
  {
    id: 'lb-vid-stock2',
    scope: 'library',
    category: 'other',
    mediaKind: 'video',
    name: '车流延时',
    subtitle: '库存',
  },
  {
    id: 'lb-aud-whoosh',
    scope: 'library',
    category: 'other',
    mediaKind: 'audio',
    name: '转场 whoosh',
  },
  {
    id: 'lb-aud-piano',
    scope: 'library',
    category: 'other',
    mediaKind: 'audio',
    name: '钢琴氛围垫底',
    subtitle: '2:00',
  },
] as const

export function listCanvasMentionAssets(
  scope: CanvasMentionScope,
  category: CanvasMentionCategory,
  mediaKind?: CanvasMentionMediaKind,
): CanvasMentionAsset[] {
  return CANVAS_MENTION_MOCK.filter((item) => {
    if (item.scope !== scope) return false
    if (item.category !== category) return false
    if (category === 'other' && mediaKind && item.mediaKind !== mediaKind) return false
    return true
  })
}

/** 跨 当前画布 / 项目 / 资产库 全量搜索 */
export function searchCanvasMentionAssets(query: string): CanvasMentionAsset[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return CANVAS_MENTION_MOCK.filter((item) => {
    const name = item.name.toLowerCase()
    const sub = (item.subtitle || '').toLowerCase()
    return name.includes(q) || sub.includes(q)
  })
}

export function mentionAssetIcon(asset: CanvasMentionAsset): string {
  if (asset.category === 'character') return 'user'
  if (asset.category === 'scene') return 'imageFrame'
  if (asset.category === 'prop') return 'star'
  if (asset.mediaKind === 'video') return 'videoPlay'
  if (asset.mediaKind === 'audio') return 'waveform'
  return 'imageFrame'
}
