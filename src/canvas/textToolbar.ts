import type { CanvasTextStyle } from '@/types/canvas'

/** 文本格式栏动作定义 — UI 与行为解耦，便于后续接富文本引擎 */

export type TextToolbarActionId =
  | 'color'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'paragraph'
  | 'bold'
  | 'italic'
  | 'bullet'
  | 'number'
  | 'divider'
  | 'highlight'
  | 'duplicate'
  | 'saveAsset'
  | 'expand'

export interface TextToolbarItem {
  id: TextToolbarActionId
  /** NavIcon name；无则用 label 文字按钮 */
  icon?: string
  /** 直接显示的短标签，如 H1 */
  label?: string
  /** i18n key under canvas.textToolbar.* */
  titleKey: string
  /** 是否属于块级样式互斥组 */
  blockStyle?: CanvasTextStyle
  /** 视觉分隔 */
  sepAfter?: boolean
  /** 本期仅 UI，行为后置 */
  stub?: boolean
  /** 全屏编辑顶栏是否展示（图二仅格式类） */
  inFullscreen?: boolean
}

/** 文本模块窗口预设色（含默认 = null） */
export const TEXT_CARD_COLOR_PRESETS: readonly (string | null)[] = [
  null,
  '#1a1d26',
  '#243044',
  '#1e3a5f',
  '#1a3d32',
  '#3d2a1a',
  '#3d1f2a',
  '#2a2540',
  '#3a3a3a',
  '#e8e6e1',
  '#ffffff',
] as const

/** 根据窗口底色决定前景文案色，保证对比度 */
export function cardForeground(cardColor?: string | null): string {
  if (!cardColor) return ''
  const hex = cardColor.replace('#', '')
  if (hex.length !== 6) return '#f4f4f5'
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luma > 0.62 ? '#1c1917' : '#f4f4f5'
}

export const TEXT_TOOLBAR_ITEMS: readonly TextToolbarItem[] = [
  { id: 'color', titleKey: 'color', sepAfter: true },
  { id: 'h1', label: 'H1', titleKey: 'h1', blockStyle: 'h1', inFullscreen: true },
  { id: 'h2', label: 'H2', titleKey: 'h2', blockStyle: 'h2', inFullscreen: true },
  { id: 'h3', label: 'H3', titleKey: 'h3', blockStyle: 'h3', inFullscreen: true },
  {
    id: 'paragraph',
    label: '¶',
    titleKey: 'paragraph',
    blockStyle: 'paragraph',
    sepAfter: true,
    inFullscreen: true,
  },
  { id: 'bold', label: 'B', titleKey: 'bold', inFullscreen: true },
  { id: 'italic', label: 'I', titleKey: 'italic', sepAfter: true, inFullscreen: true },
  { id: 'bullet', icon: 'listBullet', titleKey: 'bullet', inFullscreen: true },
  { id: 'number', icon: 'listOrdered', titleKey: 'number', inFullscreen: true },
  { id: 'divider', icon: 'listDivider', titleKey: 'divider', sepAfter: true, inFullscreen: true },
  { id: 'highlight', icon: 'sparkle', titleKey: 'highlight', stub: true },
  { id: 'duplicate', icon: 'copy', titleKey: 'duplicate', stub: true },
  { id: 'saveAsset', icon: 'folder', titleKey: 'saveAsset', stub: true },
  { id: 'expand', icon: 'expand', titleKey: 'expand' },
] as const
