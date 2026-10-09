/**
 * Workflow 持久化契约（入库 / 导出 JSON 用）。
 * 运行时画布仍可用 CanvasDocument；经 serialize / deserialize 往返。
 */
import type {
  CanvasAssetCategoryDef,
  CanvasAssetEntityDef,
  CanvasAssetCategoryNodeDef,
  CanvasGenStatus,
  CanvasNodeKind,
  CanvasScriptAssetStatus,
  CanvasScriptSourceKind,
  CanvasStoryboardPayload,
  CanvasStoryboardVideoTarget,
  CanvasTextStyle,
} from '@/types/canvas'

/** 当前持久化 schema；升级时在 migrate 里递增并写迁移 */
export const WORKFLOW_SCHEMA_VERSION = 1 as const

export type WorkflowSourcePort = 'out' | 'context'
export type WorkflowTargetPort = 'ref' | 'firstFrame' | 'lastFrame' | 'audio'

export interface WorkflowNodeSize {
  width: number
  height: number
}

interface NodeConfigBase {
  title: string
  model: string
  status: CanvasGenStatus
  errorMessage?: string
  /** 节点左下角备注 */
  note?: string
}

export interface TextNodeConfig extends NodeConfigBase {
  kind: 'text'
  prompt: string
  bodyText: string
  textStyle: CanvasTextStyle
  cardColor?: string
  deepThinking?: boolean
}

/** 剧本节点：字段与文本一致，kind 区分 */
export interface ScriptNodeConfig extends NodeConfigBase {
  kind: 'script'
  prompt: string
  bodyText: string
  textStyle: CanvasTextStyle
  cardColor?: string
  assetStatus: CanvasScriptAssetStatus
  sourceKind?: CanvasScriptSourceKind
  sourceFileName?: string
  episodeCount?: number
  deepThinking?: boolean
}

export interface ImageNodeConfig extends NodeConfigBase {
  kind: 'image'
  prompt: string
  ratio: string
  styleLabel?: string
  mediaUrl?: string
  thumbUrl?: string
}

/** 道具节点：字段与图片一致，kind 区分 */
export interface PropNodeConfig extends NodeConfigBase {
  kind: 'prop'
  prompt: string
  ratio: string
  styleLabel?: string
  mediaUrl?: string
  thumbUrl?: string
}

export interface VideoNodeConfig extends NodeConfigBase {
  kind: 'video'
  prompt: string
  ratio: string
  duration: number
  resolution?: string
  refMode?: string
  seed?: string
  styleLabel?: string
  mediaUrl?: string
  thumbUrl?: string
  /** 来源分镜镜头 id，便于再次点同一条 out 时回到已有视频 */
  storyboardShotId?: string
}

export interface AudioNodeConfig extends NodeConfigBase {
  kind: 'audio'
  prompt: string
  mediaUrl?: string
}

export interface PlaceholderNodeConfig extends NodeConfigBase {
  kind: 'character' | 'scene' | 'director3d'
  prompt: string
  ratio?: string
  styleLabel?: string
  mediaUrl?: string
  thumbUrl?: string
}

/** 资产组节点：分类 + 实体（实体下挂多 look） */
export interface AssetGroupNodeConfig extends NodeConfigBase {
  kind: 'assetGroup'
  categories: CanvasAssetCategoryDef[]
  entities: CanvasAssetEntityDef[]
  activeCategoryId?: string
}

/** 只展示后台分类定义，并作为具体资产节点的上游 */
export interface AssetCategoryNodeConfig extends NodeConfigBase {
  kind: 'assetCategory'
  category: CanvasAssetCategoryNodeDef
}

/** 分镜节点：场次列表 + 镜头列表，视频地址挂在场次/镜头上 */
export interface StoryboardNodeConfig extends NodeConfigBase {
  kind: 'storyboard'
  storyboard: CanvasStoryboardPayload
  videoTarget?: CanvasStoryboardVideoTarget
}

export type WorkflowNodeConfig =
  | TextNodeConfig
  | ScriptNodeConfig
  | ImageNodeConfig
  | PropNodeConfig
  | VideoNodeConfig
  | AudioNodeConfig
  | PlaceholderNodeConfig
  | AssetGroupNodeConfig
  | AssetCategoryNodeConfig
  | StoryboardNodeConfig

export interface WorkflowNode {
  id: string
  type: CanvasNodeKind
  position: { x: number; y: number }
  size?: WorkflowNodeSize
  config: WorkflowNodeConfig
}

export interface WorkflowEdge {
  id: string
  source: string
  sourcePort: WorkflowSourcePort
  target: string
  targetPort: WorkflowTargetPort
}

export interface WorkflowDocument {
  schemaVersion: typeof WORKFLOW_SCHEMA_VERSION | number
  id: string
  title: string
  updatedAt: string
  viewport: { x: number; y: number; zoom: number }
  aspectRatio?: string
  styleLabel?: string
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}
