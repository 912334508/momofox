/**
 * 按 kind 校验并规范化 WorkflowNodeConfig。
 * 持久化读入 / 往返时统一走这里，避免脏字段进入契约。
 */
import {
  createDefaultAssetCategories,
  createEmptyNodeData,
  defaultModelFor,
  type CanvasAssetCategoryDef,
  type CanvasAssetCategoryNodeDef,
  type CanvasAssetEntityDef,
  type CanvasAssetLookDef,
  type CanvasGenStatus,
  type CanvasNodeData,
  type CanvasNodeKind,
  type CanvasScriptAssetStatus,
  type CanvasScriptSourceKind,
  type CanvasTextStyle,
} from '@/types/canvas'
import {
  normalizeStoryboardPayload,
  normalizeStoryboardVideoTarget,
} from '@/canvas/storyboardModel'
import type {
  AssetGroupNodeConfig,
  AssetCategoryNodeConfig,
  AudioNodeConfig,
  ImageNodeConfig,
  PlaceholderNodeConfig,
  PropNodeConfig,
  ScriptNodeConfig,
  StoryboardNodeConfig,
  TextNodeConfig,
  VideoNodeConfig,
  WorkflowNodeConfig,
} from '@/canvas/workflow/types'

const STATUSES: readonly CanvasGenStatus[] = ['idle', 'running', 'ready', 'error']
const TEXT_STYLES: readonly CanvasTextStyle[] = ['paragraph', 'h1', 'h2', 'h3']
const ASSET_STATUSES: readonly CanvasScriptAssetStatus[] = ['idle', 'running', 'ready', 'error']
const SCRIPT_SOURCE_KINDS: readonly CanvasScriptSourceKind[] = ['screenplay', 'novel']
const NODE_KINDS: readonly CanvasNodeKind[] = [
  'character', 'scene', 'director3d', 'text', 'script', 'image', 'prop',
  'video', 'audio', 'assetGroup', 'assetCategory', 'storyboard',
]

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback
}

function asNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function asStatus(v: unknown): CanvasGenStatus {
  return STATUSES.includes(v as CanvasGenStatus) ? (v as CanvasGenStatus) : 'idle'
}

function asTextStyle(v: unknown): CanvasTextStyle {
  return TEXT_STYLES.includes(v as CanvasTextStyle) ? (v as CanvasTextStyle) : 'paragraph'
}

function asAssetStatus(v: unknown): CanvasScriptAssetStatus {
  return ASSET_STATUSES.includes(v as CanvasScriptAssetStatus)
    ? (v as CanvasScriptAssetStatus)
    : 'idle'
}

function optionalScriptSourceKind(v: unknown): CanvasScriptSourceKind | undefined {
  return SCRIPT_SOURCE_KINDS.includes(v as CanvasScriptSourceKind)
    ? (v as CanvasScriptSourceKind)
    : undefined
}

function asNodeKind(v: unknown, fallback: CanvasNodeKind): CanvasNodeKind {
  return NODE_KINDS.includes(v as CanvasNodeKind) ? (v as CanvasNodeKind) : fallback
}

function optionalString(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined
}

function optionalBoolean(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined
}

function baseFrom(raw: Record<string, unknown>, type: CanvasNodeKind) {
  return {
    title: asString(raw.title, type),
    model: asString(raw.model, defaultModelFor(type)),
    status: asStatus(raw.status),
    errorMessage: optionalString(raw.errorMessage),
    note: optionalString(raw.note),
  }
}

/** 严格规范化 ImageNodeConfig（图片样板契约） */
export function normalizeImageConfig(raw: unknown, fallbackTitle = 'image'): ImageNodeConfig {
  const r = isRecord(raw) ? raw : {}
  const defaults = createEmptyNodeData('image', fallbackTitle)
  return {
    kind: 'image',
    title: asString(r.title, fallbackTitle),
    model: asString(r.model, defaults.model),
    status: asStatus(r.status),
    errorMessage: optionalString(r.errorMessage),
    note: optionalString(r.note),
    prompt: asString(r.prompt),
    ratio: asString(r.ratio, defaults.ratio ?? '16:9'),
    styleLabel: optionalString(r.styleLabel),
    mediaUrl: optionalString(r.mediaUrl),
    thumbUrl: optionalString(r.thumbUrl),
  }
}

/** 道具与图片同契约 */
export function normalizePropConfig(raw: unknown, fallbackTitle = 'prop'): PropNodeConfig {
  const r = isRecord(raw) ? raw : {}
  const defaults = createEmptyNodeData('prop', fallbackTitle)
  return {
    kind: 'prop',
    title: asString(r.title, fallbackTitle),
    model: asString(r.model, defaults.model),
    status: asStatus(r.status),
    errorMessage: optionalString(r.errorMessage),
    note: optionalString(r.note),
    prompt: asString(r.prompt),
    ratio: asString(r.ratio, defaults.ratio ?? '16:9'),
    styleLabel: optionalString(r.styleLabel),
    mediaUrl: optionalString(r.mediaUrl),
    thumbUrl: optionalString(r.thumbUrl),
  }
}

export function normalizeTextConfig(raw: unknown, fallbackTitle = 'text'): TextNodeConfig {
  const r = isRecord(raw) ? raw : {}
  const defaults = createEmptyNodeData('text', fallbackTitle)
  return {
    kind: 'text',
    ...baseFrom(r, 'text'),
    prompt: asString(r.prompt),
    bodyText: asString(r.bodyText),
    textStyle: asTextStyle(r.textStyle ?? defaults.textStyle),
    cardColor: optionalString(r.cardColor),
    deepThinking: optionalBoolean(r.deepThinking) ?? false,
  }
}

export function normalizeScriptConfig(raw: unknown, fallbackTitle = 'script'): ScriptNodeConfig {
  const r = isRecord(raw) ? raw : {}
  const defaults = createEmptyNodeData('script', fallbackTitle)
  return {
    kind: 'script',
    ...baseFrom(r, 'script'),
    prompt: asString(r.prompt),
    bodyText: asString(r.bodyText),
    textStyle: asTextStyle(r.textStyle ?? defaults.textStyle),
    cardColor: optionalString(r.cardColor),
    assetStatus: asAssetStatus(r.assetStatus),
    sourceKind: optionalScriptSourceKind(r.sourceKind),
    sourceFileName: optionalString(r.sourceFileName),
    episodeCount: (() => {
      const n = asNumber(r.episodeCount, 0)
      return n >= 1 ? Math.min(n, 200) : undefined
    })(),
    deepThinking: optionalBoolean(r.deepThinking) ?? false,
  }
}

export function normalizeVideoConfig(raw: unknown, fallbackTitle = 'video'): VideoNodeConfig {
  const r = isRecord(raw) ? raw : {}
  const defaults = createEmptyNodeData('video', fallbackTitle)
  return {
    kind: 'video',
    ...baseFrom(r, 'video'),
    prompt: asString(r.prompt),
    ratio: asString(r.ratio, defaults.ratio ?? '16:9'),
    duration: asNumber(r.duration, defaults.duration ?? 10),
    resolution: optionalString(r.resolution) ?? defaults.resolution,
    refMode: optionalString(r.refMode) ?? defaults.refMode,
    seed: optionalString(r.seed),
    styleLabel: optionalString(r.styleLabel) ?? defaults.styleLabel,
    mediaUrl: optionalString(r.mediaUrl),
    thumbUrl: optionalString(r.thumbUrl),
    storyboardShotId: optionalString(r.storyboardShotId),
  }
}

/** 运行时扁平 data → 已校验的 VideoNodeConfig */
export function videoConfigFromData(
  data: {
    title?: string
    model?: string
    status?: CanvasGenStatus
    errorMessage?: string
    prompt?: string
    ratio?: string
    duration?: number
    resolution?: string
    refMode?: string
    seed?: string
    styleLabel?: string
    mediaUrl?: string
    thumbUrl?: string
  },
): VideoNodeConfig {
  return normalizeVideoConfig({ kind: 'video', ...data }, data.title || 'video')
}

/** 仅允许 VideoNodeConfig 字段写入 data */
export function videoConfigToDataPatch(
  patch: Partial<Omit<VideoNodeConfig, 'kind'>>,
): Partial<CanvasNodeData> {
  const out: Partial<CanvasNodeData> = {}
  if ('title' in patch && patch.title !== undefined) out.title = patch.title
  if ('model' in patch && patch.model !== undefined) out.model = patch.model
  if ('status' in patch && patch.status !== undefined) out.status = patch.status
  if ('errorMessage' in patch) out.errorMessage = patch.errorMessage
  if ('prompt' in patch && patch.prompt !== undefined) out.prompt = patch.prompt
  if ('ratio' in patch && patch.ratio !== undefined) out.ratio = patch.ratio
  if ('duration' in patch && patch.duration !== undefined) out.duration = patch.duration
  if ('resolution' in patch) out.resolution = patch.resolution
  if ('refMode' in patch) out.refMode = patch.refMode
  if ('seed' in patch) out.seed = patch.seed
  if ('styleLabel' in patch) out.styleLabel = patch.styleLabel
  if ('mediaUrl' in patch) out.mediaUrl = patch.mediaUrl
  if ('thumbUrl' in patch) out.thumbUrl = patch.thumbUrl
  return out
}

export function normalizeAudioConfig(raw: unknown, fallbackTitle = 'audio'): AudioNodeConfig {
  const r = isRecord(raw) ? raw : {}
  return {
    kind: 'audio',
    title: asString(r.title, fallbackTitle),
    model: asString(r.model, defaultModelFor('audio')),
    status: asStatus(r.status),
    errorMessage: optionalString(r.errorMessage),
    note: optionalString(r.note),
    prompt: asString(r.prompt),
    mediaUrl: optionalString(r.mediaUrl),
  }
}

export function normalizePlaceholderConfig(
  type: 'character' | 'scene' | 'director3d',
  raw: unknown,
  fallbackTitle?: string,
): PlaceholderNodeConfig {
  const r = isRecord(raw) ? raw : {}
  return {
    kind: type,
    ...baseFrom(r, type),
    title: asString(r.title, fallbackTitle ?? type),
    prompt: asString(r.prompt),
    ratio: optionalString(r.ratio),
    styleLabel: optionalString(r.styleLabel),
    mediaUrl: optionalString(r.mediaUrl),
    thumbUrl: optionalString(r.thumbUrl),
  }
}

function normalizeLook(raw: unknown): CanvasAssetLookDef | null {
  if (!isRecord(raw)) return null
  const id = asString(raw.id)
  if (!id) return null
  return {
    id,
    url: optionalString(raw.url),
    isCanonical: raw.isCanonical === true,
  }
}

function normalizeEntity(raw: unknown): CanvasAssetEntityDef | null {
  if (!isRecord(raw)) return null
  const id = asString(raw.id)
  if (!id) return null
  const looksRaw = Array.isArray(raw.looks) ? raw.looks : []
  const looks = looksRaw.map(normalizeLook).filter((l): l is CanvasAssetLookDef => !!l)
  const status = raw.status === 'ready' ? 'ready' : 'draft'
  return {
    id,
    name: asString(raw.name, id),
    categoryId: asString(raw.categoryId, 'character'),
    status,
    looks,
    canonicalLookId: optionalString(raw.canonicalLookId),
  }
}

function normalizeCategory(raw: unknown): CanvasAssetCategoryDef | null {
  if (!isRecord(raw)) return null
  const id = asString(raw.id)
  if (!id) return null
  return {
    id,
    label: optionalString(raw.label),
    system: raw.system === true,
  }
}

export function normalizeAssetGroupConfig(
  raw: unknown,
  fallbackTitle = 'assetGroup',
): AssetGroupNodeConfig {
  const r = isRecord(raw) ? raw : {}
  const catsRaw = Array.isArray(r.categories) ? r.categories : []
  const entsRaw = Array.isArray(r.entities) ? r.entities : []
  const categories =
    catsRaw.map(normalizeCategory).filter((c): c is CanvasAssetCategoryDef => !!c)
  const entities =
    entsRaw.map(normalizeEntity).filter((e): e is CanvasAssetEntityDef => !!e)
  return {
    kind: 'assetGroup',
    ...baseFrom(r, 'assetGroup'),
    title: asString(r.title, fallbackTitle),
    categories: categories.length ? categories : createDefaultAssetCategories(),
    entities,
    activeCategoryId: optionalString(r.activeCategoryId) ?? 'character',
  }
}

export function normalizeAssetCategoryConfig(
  raw: unknown,
  fallbackTitle = 'assetCategory',
): AssetCategoryNodeConfig {
  const r = isRecord(raw) ? raw : {}
  const categoryRaw = isRecord(r.category) ? r.category : {}
  const defaultNodeKind = asNodeKind(categoryRaw.defaultNodeKind, 'image')
  const outputNodeKindsRaw = Array.isArray(categoryRaw.outputNodeKinds)
    ? categoryRaw.outputNodeKinds
    : []
  const outputNodeKinds = [
    ...new Set(outputNodeKindsRaw.map((kind) => asNodeKind(kind, defaultNodeKind))),
  ]
  const category: CanvasAssetCategoryNodeDef = {
    id: asString(categoryRaw.id, 'asset-category'),
    label: asString(categoryRaw.label, fallbackTitle),
    icon: optionalString(categoryRaw.icon),
    defaultNodeKind,
    outputNodeKinds: outputNodeKinds.length ? outputNodeKinds : [defaultNodeKind],
  }
  // 其他资产：历史文档可能缺 video，统一补齐 image/audio/video
  if (category.id === 'other') {
    category.outputNodeKinds = [
      ...new Set([...(category.outputNodeKinds ?? []), 'image', 'audio', 'video'] as CanvasNodeKind[]),
    ]
  }
  return {
    kind: 'assetCategory',
    ...baseFrom(r, 'assetCategory'),
    title: asString(r.title, category.label),
    category,
  }
}

export function normalizeStoryboardConfig(
  raw: unknown,
  fallbackTitle = 'storyboard',
): StoryboardNodeConfig {
  const r = isRecord(raw) ? raw : {}
  const storyboard = normalizeStoryboardPayload(r.storyboard ?? r)
  const headline = storyboard.episodes[0]?.name || storyboard.projectName || fallbackTitle
  return {
    kind: 'storyboard',
    ...baseFrom(r, 'storyboard'),
    title: asString(r.title, headline),
    storyboard,
    videoTarget: normalizeStoryboardVideoTarget(r.videoTarget),
  }
}

/** 按节点 type 规范化任意 config；非法则回落到空配置 */
export function normalizeNodeConfig(type: CanvasNodeKind, raw: unknown): WorkflowNodeConfig {
  const title = isRecord(raw) ? asString(raw.title, type) : type
  switch (type) {
    case 'text':
      return normalizeTextConfig(raw, title)
    case 'script':
      return normalizeScriptConfig(raw, title)
    case 'image':
      return normalizeImageConfig(raw, title)
    case 'prop':
      return normalizePropConfig(raw, title)
    case 'video':
      return normalizeVideoConfig(raw, title)
    case 'audio':
      return normalizeAudioConfig(raw, title)
    case 'assetGroup':
      return normalizeAssetGroupConfig(raw, title)
    case 'assetCategory':
      return normalizeAssetCategoryConfig(raw, title)
    case 'storyboard':
      return normalizeStoryboardConfig(raw, title)
    case 'character':
    case 'scene':
    case 'director3d':
      return normalizePlaceholderConfig(type, raw, title)
    default:
      return normalizePlaceholderConfig('character', raw, title)
  }
}

/** 运行时扁平 data → 已校验的 ImageNodeConfig（UI 只认这些字段） */
export function imageConfigFromData(
  data: {
    title?: string
    model?: string
    status?: CanvasGenStatus
    errorMessage?: string
    prompt?: string
    ratio?: string
    styleLabel?: string
    mediaUrl?: string
    thumbUrl?: string
  },
): ImageNodeConfig {
  return normalizeImageConfig({ kind: 'image', ...data }, data.title || 'image')
}

export function propConfigFromData(
  data: {
    title?: string
    model?: string
    status?: CanvasGenStatus
    errorMessage?: string
    prompt?: string
    ratio?: string
    styleLabel?: string
    mediaUrl?: string
    thumbUrl?: string
  },
): PropNodeConfig {
  return normalizePropConfig({ kind: 'prop', ...data }, data.title || 'prop')
}

/** 图片 / 道具共用写回 patch（字段一致） */
export function imageConfigToDataPatch(
  patch: Partial<Omit<ImageNodeConfig | PropNodeConfig, 'kind'>>,
): Partial<CanvasNodeData> {
  const out: Partial<CanvasNodeData> = {}
  if ('title' in patch && patch.title !== undefined) out.title = patch.title
  if ('model' in patch && patch.model !== undefined) out.model = patch.model
  if ('status' in patch && patch.status !== undefined) out.status = patch.status
  if ('errorMessage' in patch) out.errorMessage = patch.errorMessage
  if ('prompt' in patch && patch.prompt !== undefined) out.prompt = patch.prompt
  if ('ratio' in patch && patch.ratio !== undefined) out.ratio = patch.ratio
  if ('styleLabel' in patch) out.styleLabel = patch.styleLabel
  if ('mediaUrl' in patch) out.mediaUrl = patch.mediaUrl
  if ('thumbUrl' in patch) out.thumbUrl = patch.thumbUrl
  return out
}
