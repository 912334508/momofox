/**
 * 节点类型注册表 — 新增 kind 只改此处。
 *
 * 生命周期约定（操作栏 / 编辑栏各自独立）：
 * - 每种节点的 topConsole、editPanel 是独立组件，自包含 UI + 写回（inject ffCanvas）
 * - Board 只挂通用 Host，禁止出现 if (kind === 'image') 业务分支
 * - 新增节点：新建 *TopConsole / *EditPanel → registry 登记 → 不动其它 kind 文件
 *
 * 新增检查清单：
 * 1. types/canvas.ts 补 CanvasNodeKind + defaultSize + createEmptyNodeData
 * 2. canvas/workflow/types.ts 补对应 *NodeConfig 判别联合分支
 * 3. canvas/workflow/normalizeConfig.ts 补 normalize*
 * 4. 本文件加一条：component / editPanel? / topConsole? / menus / models
 * 5. i18n 五语种补 kind 文案
 * 6. 不要改其它 kind 的面板文件；serialize / Board 主流程无需改
 */
import { markRaw, type Component } from 'vue'
import MediaNode from '@/components/canvas/MediaNode.vue'
import TextNode from '@/components/canvas/TextNode.vue'
import ImageNode from '@/components/canvas/ImageNode.vue'
import TextEditPanel from '@/components/canvas/edit/TextEditPanel.vue'
import ImageEditPanel from '@/components/canvas/edit/ImageEditPanel.vue'
import ImageTopConsole from '@/components/canvas/ImageTopConsole.vue'
import CharacterEditPanel from '@/components/canvas/edit/CharacterEditPanel.vue'
import CharacterTopConsole from '@/components/canvas/CharacterTopConsole.vue'
import SceneEditPanel from '@/components/canvas/edit/SceneEditPanel.vue'
import SceneTopConsole from '@/components/canvas/SceneTopConsole.vue'
import PromptEditPanel from '@/components/canvas/edit/PromptEditPanel.vue'
import type { CanvasModelOption, CanvasNodeKind } from '@/types/canvas'
import { CANVAS_DEFAULT_MODELS } from '@/types/canvas'

export type CanvasPortSide = 'ref' | 'out'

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
  /** 画布上的节点卡片 */
  component: Component
  /**
   * 模块编辑栏（节点下方）。null = 不显示编辑栏。
   * 按 kind 独立组件，禁止在共享宿主里堆业务 if。
   */
  editPanel: Component | null
  /**
   * 模块操作栏（节点上方）。按 kind 独立组件，自包含业务。
   * null = 不显示。由 NodeTopHost 按选中节点挂载。
   */
  topConsole: Component | null
  /** 全屏遮罩 class，供 Board 忽略列表 / 浮动栏隐藏 */
  fullscreenMaskClass?: string
  quickAdd: CanvasQuickAddMeta
  inAddPanel: boolean
  models: CanvasModelOption[]
  canGenerate: boolean
  refMenu: readonly CanvasNodeKind[]
  outMenu: readonly CanvasNodeKind[]
}

const media = markRaw(MediaNode)
const text = markRaw(TextNode)
const image = markRaw(ImageNode)
/** 编辑栏 / 操作栏不进 Vue Flow 响应式节点，勿 markRaw 成「空壳」以免 <component :is> 解析失败 */
const textEdit = TextEditPanel
const imageEdit = ImageEditPanel
const imageTop = ImageTopConsole
const characterEdit = CharacterEditPanel
const characterTop = CharacterTopConsole
const sceneEdit = SceneEditPanel
const sceneTop = SceneTopConsole
const promptEdit = PromptEditPanel

/**
 * 单一真相源：Vue Flow nodeTypes、空态 QuickAdd、添加面板、端口菜单、编辑栏均由此派生。
 * component / editPanel 使用 markRaw，避免被做成深层响应式。
 */
export const CANVAS_NODE_REGISTRY: readonly CanvasNodeDefinition[] = [
  {
    kind: 'character',
    component: media,
    editPanel: characterEdit,
    topConsole: characterTop,
    fullscreenMaskClass: 'ff-character-fs-mask',
    quickAdd: { icon: 'user', order: 10, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.character,
    canGenerate: true,
    refMenu: ['text', 'image', 'character'],
    outMenu: ['image', 'video', 'audio', 'character'],
  },
  {
    kind: 'scene',
    component: media,
    editPanel: sceneEdit,
    topConsole: sceneTop,
    fullscreenMaskClass: 'ff-scene-fs-mask',
    quickAdd: { icon: 'building', order: 20, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.scene,
    canGenerate: true,
    refMenu: ['text', 'image', 'scene'],
    outMenu: ['image', 'video', 'scene'],
  },
  {
    kind: 'director3d',
    component: media,
    editPanel: null,
    topConsole: null,
    quickAdd: { icon: 'director3d', order: 30, badge: 'new', enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.director3d,
    canGenerate: false,
    refMenu: [],
    outMenu: [],
  },
  {
    kind: 'video',
    component: media,
    editPanel: promptEdit,
    topConsole: null,
    quickAdd: { icon: 'videoPlay', order: 40, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.video,
    canGenerate: true,
    refMenu: ['text', 'image', 'video', 'audio', 'character', 'scene'],
    outMenu: ['video'],
  },
  {
    kind: 'image',
    component: image,
    editPanel: imageEdit,
    topConsole: imageTop,
    fullscreenMaskClass: 'ff-image-fs-mask',
    quickAdd: { icon: 'imageFrame', order: 50, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.image,
    canGenerate: true,
    refMenu: ['text', 'image', 'character', 'scene'],
    outMenu: ['image', 'video', 'audio', 'character', 'scene'],
  },
  {
    kind: 'text',
    component: text,
    editPanel: textEdit,
    topConsole: null,
    fullscreenMaskClass: 'ff-text-fs-mask',
    quickAdd: { icon: 'textLines', order: 60, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.text,
    canGenerate: true,
    refMenu: ['text', 'image'],
    outMenu: ['text', 'image', 'video', 'audio', 'character', 'scene'],
  },
  {
    kind: 'audio',
    component: media,
    editPanel: promptEdit,
    topConsole: null,
    quickAdd: { icon: 'waveform', order: 70, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.audio,
    canGenerate: true,
    refMenu: ['text', 'image', 'audio', 'character'],
    outMenu: ['audio', 'video'],
  },
] as const

let cachedNodeTypes: Record<string, Component> | null = null

export function getCanvasNodeTypes(): Record<string, Component> {
  if (!cachedNodeTypes) {
    cachedNodeTypes = Object.fromEntries(
      CANVAS_NODE_REGISTRY.map((d) => [d.kind, d.component]).filter(
        (entry): entry is [CanvasNodeKind, Component] => {
          const comp = entry[1]
          return comp != null && (typeof comp === 'object' || typeof comp === 'function')
        },
      ),
    ) as Record<string, Component>
  }
  return cachedNodeTypes
}

if (import.meta.hot) {
  import.meta.hot.accept(() => {
    cachedNodeTypes = null
  })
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

export function getPortMenu(
  kind: CanvasNodeKind,
  side: CanvasPortSide,
): readonly CanvasNodeKind[] {
  const def = getNodeDefinition(kind)
  if (!def) return []
  return side === 'ref' ? def.refMenu : def.outMenu
}

export function canConnectKinds(
  sourceKind: CanvasNodeKind,
  targetKind: CanvasNodeKind,
): boolean {
  return getPortMenu(targetKind, 'ref').includes(sourceKind)
}

export function kindIcon(kind: CanvasNodeKind): string {
  return getNodeDefinition(kind)?.quickAdd.icon ?? 'textLines'
}
