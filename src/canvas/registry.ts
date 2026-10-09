/**
 * 节点类型注册表 — 新增 kind 只改此处。
 *
 * 生命周期约定（操作栏 / 编辑栏各自独立）：
 * - 图片类（character / scene / image / prop）共用 MediaImageEditPanel
 * - 文本节点使用 TextEditPanel；剧本节点使用独立 ScriptEditPanel
 * - 新增其它 kind：再建独立 EditPanel；图片类 / 文本类分别挂共用面板即可
 * - Board 只挂通用 Host，禁止出现 if (kind === 'image') 业务分支
 * - 新增节点：新建 *TopConsole / *EditPanel → registry 登记 → 不动其它 kind 文件
 *
 * 新增检查清单：
 * 1. types/canvas.ts 补 CanvasNodeKind + defaultSize + createEmptyNodeData
 * 2. canvas/workflow/types.ts 补对应 *NodeConfig 判别联合分支
 * 3. canvas/workflow/normalizeConfig.ts 补 normalize*
 * 4. 本文件加一条：component / editPanel? / topConsole? / menus / models
 *    若是图片类，editPanel 用 MediaImageEditPanel
 * 5. i18n 五语种补 kind 文案
 * 6. 不要改其它 kind 的面板文件；serialize / Board 主流程无需改
 */
import { markRaw, type Component } from 'vue'
import MediaNode from '@/components/canvas/MediaNode.vue'
import TextNode from '@/components/canvas/TextNode.vue'
import ImageNode from '@/components/canvas/ImageNode.vue'
import AssetGroupNode from '@/components/canvas/AssetGroupNode.vue'
import AssetCategoryNode from '@/components/canvas/AssetCategoryNode.vue'
import StoryboardNode from '@/components/canvas/StoryboardNode.vue'
import TextEditPanel from '@/components/canvas/edit/TextEditPanel.vue'
import ScriptEditPanel from '@/components/canvas/edit/ScriptEditPanel.vue'
import MediaImageEditPanel from '@/components/canvas/edit/MediaImageEditPanel.vue'
import AudioEditPanel from '@/components/canvas/edit/AudioEditPanel.vue'
import ImageTopConsole from '@/components/canvas/ImageTopConsole.vue'
import TextTopConsole from '@/components/canvas/TextTopConsole.vue'
import CharacterTopConsole from '@/components/canvas/CharacterTopConsole.vue'
import SceneTopConsole from '@/components/canvas/SceneTopConsole.vue'
import VideoEditPanel from '@/components/canvas/edit/VideoEditPanel.vue'
import VideoTopConsole from '@/components/canvas/VideoTopConsole.vue'
import { listStoryboardShotOuts } from '@/canvas/storyboardModel'
import type { CanvasModelOption, CanvasNodeData, CanvasNodeKind } from '@/types/canvas'
import { CANVAS_DEFAULT_MODELS } from '@/types/canvas'

export type CanvasPortSide = 'ref' | 'out'

export interface CanvasPortActionItem {
  id: string
  labelKey: string
  /** 动态文案（分镜名称等），有值时优先于 labelKey */
  label?: string
  icon: string
  disabled?: boolean
}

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
  /** 数据驱动节点可按自身 payload 动态提供标准节点菜单 */
  resolveRefMenu?: (data: CanvasNodeData) => readonly CanvasNodeKind[]
  resolveOutMenu?: (data: CanvasNodeData) => readonly CanvasNodeKind[]
  /** 非“新建某 kind”的端口动作，同样接入点击 + 与拖线到空白菜单 */
  refActions?: readonly CanvasPortActionItem[]
  outActions?: readonly CanvasPortActionItem[]
  /** 按节点数据生成下游动作（分镜列表 → 每条一个视频 out） */
  resolveOutActions?: (data: CanvasNodeData) => readonly CanvasPortActionItem[]
  /** 下游菜单标题，缺省为「引用该节点生成」 */
  outMenuTitleKey?: string
}

const media = markRaw(MediaNode)
const text = markRaw(TextNode)
const image = markRaw(ImageNode)
const assetGroup = markRaw(AssetGroupNode)
const assetCategory = markRaw(AssetCategoryNode)
const storyboardNode = markRaw(StoryboardNode)
/** 编辑栏 / 操作栏不进 Vue Flow 响应式节点，勿 markRaw 成「空壳」以免 <component :is> 解析失败 */
const textEdit = TextEditPanel
const scriptEdit = ScriptEditPanel
const textTop = TextTopConsole
/** 角色 / 场景 / 图片 / 道具 共用图片类编辑栏 */
const mediaImageEdit = MediaImageEditPanel
const imageTop = ImageTopConsole
const characterTop = CharacterTopConsole
const sceneTop = SceneTopConsole
const audioEdit = AudioEditPanel
const videoEdit = VideoEditPanel
const videoTop = VideoTopConsole

/**
 * 单一真相源：Vue Flow nodeTypes、空态 QuickAdd、添加面板、端口菜单、编辑栏均由此派生。
 * component / editPanel 使用 markRaw，避免被做成深层响应式。
 */
export const CANVAS_NODE_REGISTRY: readonly CanvasNodeDefinition[] = [
  {
    kind: 'character',
    component: media,
    editPanel: mediaImageEdit,
    topConsole: characterTop,
    fullscreenMaskClass: 'ff-character-fs-mask',
    quickAdd: { icon: 'user', order: 10, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.character,
    canGenerate: true,
    refMenu: ['text', 'image', 'prop', 'character', 'script'],
    outMenu: ['text', 'image', 'prop', 'video', 'audio', 'character'],
  },
  {
    kind: 'scene',
    component: media,
    editPanel: mediaImageEdit,
    topConsole: sceneTop,
    fullscreenMaskClass: 'ff-scene-fs-mask',
    quickAdd: { icon: 'building', order: 20, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.scene,
    canGenerate: true,
    refMenu: ['text', 'image', 'prop', 'scene', 'script'],
    outMenu: ['text', 'image', 'prop', 'video', 'scene'],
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
    editPanel: videoEdit,
    topConsole: videoTop,
    fullscreenMaskClass: 'ff-video-fs-mask',
    quickAdd: { icon: 'videoPlay', order: 40, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.video,
    canGenerate: true,
    refMenu: ['text', 'image', 'prop', 'video', 'audio', 'character', 'scene'],
    outMenu: ['video', 'image', 'audio', 'text'],
  },
  {
    kind: 'image',
    component: image,
    editPanel: mediaImageEdit,
    topConsole: imageTop,
    fullscreenMaskClass: 'ff-image-fs-mask',
    quickAdd: { icon: 'imageFrame', order: 50, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.image,
    canGenerate: true,
    refMenu: ['text', 'image', 'prop', 'character', 'scene', 'video'],
    outMenu: ['text', 'image', 'prop', 'video', 'audio', 'character', 'scene'],
  },
  {
    kind: 'prop',
    component: image,
    editPanel: mediaImageEdit,
    topConsole: imageTop,
    fullscreenMaskClass: 'ff-image-fs-mask',
    quickAdd: { icon: 'star', order: 52, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.prop,
    canGenerate: true,
    refMenu: ['text', 'image', 'prop', 'character', 'scene', 'script', 'video'],
    outMenu: ['text', 'image', 'prop', 'video', 'audio', 'character', 'scene'],
  },
  {
    kind: 'text',
    component: text,
    /** 与 script 共用 TextEditPanel */
    editPanel: textEdit,
    topConsole: textTop,
    fullscreenMaskClass: 'ff-text-fs-mask',
    quickAdd: { icon: 'textLines', order: 60, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.text,
    canGenerate: true,
    /** 含 character / scene：解析结果可连到文本节点 */
    refMenu: ['text', 'image', 'prop', 'character', 'scene', 'script', 'video'],
    outMenu: ['text', 'script', 'image', 'prop', 'video', 'audio', 'character', 'scene'],
  },
  {
    kind: 'script',
    component: text,
    editPanel: scriptEdit,
    topConsole: null,
    fullscreenMaskClass: 'ff-text-fs-mask',
    quickAdd: { icon: 'script', order: 55, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.script,
    canGenerate: true,
    refMenu: ['text'],
    outMenu: [],
    outActions: [
      {
        id: 'scriptAiDecompose',
        labelKey: 'canvas.scriptAssets.aiDecompose',
        icon: 'sparkle',
      },
      {
        id: 'scriptAssetGroup',
        labelKey: 'canvas.scriptAssets.assetGroup',
        icon: 'layers',
      },
      {
        id: 'scriptStoryboard',
        labelKey: 'canvas.scriptAssets.storyboard',
        icon: 'storyboard',
      },
    ],
  },
  {
    kind: 'storyboard',
    component: storyboardNode,
    editPanel: null,
    topConsole: null,
    quickAdd: { icon: 'storyboard', order: 58, enabled: false },
    inAddPanel: false,
    models: CANVAS_DEFAULT_MODELS.storyboard,
    canGenerate: false,
    refMenu: ['script'],
    outMenu: [],
    outMenuTitleKey: 'canvas.storyboard.videoMenuTitle',
    resolveOutActions: (data) =>
      listStoryboardShotOuts(data.storyboard).map((shot) => ({
        id: `storyboardVideo:${shot.id}`,
        label: shot.name,
        labelKey: 'canvas.kind.video',
        icon: 'videoPlay',
      })),
  },
  {
    kind: 'assetGroup',
    component: assetGroup,
    editPanel: null,
    topConsole: null,
    quickAdd: { icon: 'layers', order: 56, enabled: false },
    inAddPanel: false,
    models: CANVAS_DEFAULT_MODELS.assetGroup,
    canGenerate: false,
    refMenu: ['script'],
    outMenu: [],
  },
  {
    kind: 'assetCategory',
    component: assetCategory,
    editPanel: null,
    topConsole: null,
    quickAdd: { icon: 'layers', order: 57, enabled: false },
    inAddPanel: false,
    models: CANVAS_DEFAULT_MODELS.assetCategory,
    canGenerate: false,
    refMenu: ['script'],
    outMenu: [],
    resolveOutMenu: (data) => {
      const category = data.assetCategory
      if (!category) return []
      const kinds = category.outputNodeKinds?.length
        ? [...category.outputNodeKinds]
        : [category.defaultNodeKind]
      // 其他资产历史节点可能缺 video，菜单侧兜底补齐
      if (category.id === 'other') {
        for (const k of ['image', 'audio', 'video'] as const) {
          if (!kinds.includes(k)) kinds.push(k)
        }
      }
      return kinds
    },
  },
  {
    kind: 'audio',
    component: media,
    editPanel: audioEdit,
    topConsole: null,
    quickAdd: { icon: 'waveform', order: 70, enabled: true },
    inAddPanel: true,
    models: CANVAS_DEFAULT_MODELS.audio,
    canGenerate: true,
    refMenu: ['text', 'image', 'prop', 'audio', 'character', 'video'],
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
  data?: CanvasNodeData,
): readonly CanvasNodeKind[] {
  const def = getNodeDefinition(kind)
  if (!def) return []
  const base = side === 'ref' ? def.refMenu : def.outMenu
  const resolver = side === 'ref' ? def.resolveRefMenu : def.resolveOutMenu
  const dynamic = data && resolver ? resolver(data) : []
  return dynamic.length ? [...new Set([...base, ...dynamic])] : base
}

export function getPortActions(
  kind: CanvasNodeKind,
  side: CanvasPortSide,
  data?: CanvasNodeData,
): readonly CanvasPortActionItem[] {
  const def = getNodeDefinition(kind)
  if (!def) return []
  if (side === 'out' && data && def.resolveOutActions) return def.resolveOutActions(data)
  return side === 'ref' ? (def.refActions ?? []) : (def.outActions ?? [])
}

export function getPortMenuTitleKey(kind: CanvasNodeKind, side: CanvasPortSide): string | undefined {
  if (side !== 'out') return undefined
  return getNodeDefinition(kind)?.outMenuTitleKey
}

export function canConnectKinds(
  sourceKind: CanvasNodeKind,
  targetKind: CanvasNodeKind,
  sourceData?: CanvasNodeData,
): boolean {
  if (sourceKind === 'assetCategory') {
    const category = sourceData?.assetCategory
    if (category) {
      const allowed = [
        ...(category.outputNodeKinds?.length
          ? category.outputNodeKinds
          : [category.defaultNodeKind]),
      ]
      if (category.id === 'other') {
        for (const k of ['image', 'audio', 'video'] as const) {
          if (!allowed.includes(k)) allowed.push(k)
        }
      }
      return allowed.includes(targetKind)
    }
    return ['character', 'scene', 'image', 'prop', 'video', 'audio'].includes(targetKind)
  }
  if (sourceKind === 'storyboard' && targetKind === 'video') return true
  return getPortMenu(targetKind, 'ref').includes(sourceKind)
}

export function kindIcon(kind: CanvasNodeKind): string {
  return getNodeDefinition(kind)?.quickAdd.icon ?? 'textLines'
}
