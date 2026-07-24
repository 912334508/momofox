import { markRaw, type Component } from 'vue'
import MediaNode from '@/components/canvas/MediaNode.vue'
import TextNode from '@/components/canvas/TextNode.vue'
import type { CanvasModelOption, CanvasNodeKind } from '@/types/canvas'
import { CANVAS_DEFAULT_MODELS } from '@/types/canvas'

/** 节点类型注册表 — 新增 kind 只改此处，Board 无需硬编码 */

export interface CanvasQuickAddMeta {
  /** NavIcon name */
  icon: string
  order: number
  /** i18n badge key under canvas.badge.* ，如 new */
  badge?: 'new'
  enabled: boolean
}

export interface CanvasNodeDefinition {
  kind: CanvasNodeKind
  component: Component
  quickAdd: CanvasQuickAddMeta
  /** 是否出现在左侧添加面板 */
  inAddPanel: boolean
  models: CanvasModelOption[]
  canGenerate: boolean
}

const media = markRaw(MediaNode)
const text = markRaw(TextNode)

/**
 * 单一真相源：Vue Flow nodeTypes、空态 QuickAdd、添加面板均由此派生。
 * component 使用 markRaw，避免被做成深层响应式。
 */
export const CANVAS_NODE_REGISTRY: readonly CanvasNodeDefinition[] = [
  {
    kind: 'character',
    component: media,
    quickAdd: { icon: 'user', order: 10, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.character,
    canGenerate: false,
  },
  {
    kind: 'scene',
    component: media,
    quickAdd: { icon: 'building', order: 20, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.scene,
    canGenerate: false,
  },
  {
    kind: 'director3d',
    component: media,
    quickAdd: { icon: 'director3d', order: 30, badge: 'new', enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.director3d,
    canGenerate: false,
  },
  {
    kind: 'video',
    component: media,
    quickAdd: { icon: 'videoPlay', order: 40, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.video,
    canGenerate: true,
  },
  {
    kind: 'image',
    component: media,
    quickAdd: { icon: 'imageFrame', order: 50, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.image,
    canGenerate: true,
  },
  {
    kind: 'text',
    component: text,
    quickAdd: { icon: 'textLines', order: 60, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.text,
    canGenerate: true,
  },
  {
    kind: 'audio',
    component: media,
    quickAdd: { icon: 'waveform', order: 70, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.audio,
    canGenerate: true,
  },
] as const

let cachedNodeTypes: Record<string, Component> | null = null

/** Vue Flow nodeTypes（惰性缓存） */
export function getCanvasNodeTypes(): Record<string, Component> {
  if (!cachedNodeTypes) {
    cachedNodeTypes = Object.fromEntries(
      CANVAS_NODE_REGISTRY.map((d) => [d.kind, d.component]),
    )
  }
  return cachedNodeTypes
}

export function getQuickAddItems(): CanvasNodeDefinition[] {
  return CANVAS_NODE_REGISTRY.filter((d) => d.quickAdd.enabled).sort(
    (a, b) => a.quickAdd.order - b.quickAdd.order,
  )
}

export function getAddPanelItems(): CanvasNodeDefinition[] {
  return CANVAS_NODE_REGISTRY.filter((d) => d.inAddPanel)
}

export function getNodeDefinition(kind: CanvasNodeKind): CanvasNodeDefinition | undefined {
  return CANVAS_NODE_REGISTRY.find((d) => d.kind === kind)
}

export function canGenerateKind(kind: CanvasNodeKind): boolean {
  return getNodeDefinition(kind)?.canGenerate ?? false
}
