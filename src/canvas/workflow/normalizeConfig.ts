/**
 * 按 kind 校验并规范化 WorkflowNodeConfig。
 * 持久化读入 / 往返时统一走这里，避免脏字段进入契约。
 */
import {
  createEmptyNodeData,
  defaultModelFor,
  type CanvasGenStatus,
  type CanvasNodeData,
  type CanvasNodeKind,
  type CanvasTextStyle,
} from '@/types/canvas'
import type {
  AudioNodeConfig,
  ImageNodeConfig,
  PlaceholderNodeConfig,
  TextNodeConfig,
  VideoNodeConfig,
  WorkflowNodeConfig,
} from '@/canvas/workflow/types'

const STATUSES: readonly CanvasGenStatus[] = ['idle', 'running', 'ready', 'error']
const TEXT_STYLES: readonly CanvasTextStyle[] = ['paragraph', 'h1', 'h2', 'h3']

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

function optionalString(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined
}

function baseFrom(raw: Record<string, unknown>, type: CanvasNodeKind) {
  return {
    title: asString(raw.title, type),
    model: asString(raw.model, defaultModelFor(type)),
    status: asStatus(raw.status),
    errorMessage: optionalString(raw.errorMessage),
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
    duration: asNumber(r.duration, defaults.duration ?? 5),
    mediaUrl: optionalString(r.mediaUrl),
    thumbUrl: optionalString(r.thumbUrl),
  }
}

export function normalizeAudioConfig(raw: unknown, fallbackTitle = 'audio'): AudioNodeConfig {
  const r = isRecord(raw) ? raw : {}
  return {
    kind: 'audio',
    title: asString(r.title, fallbackTitle),
    model: asString(r.model, defaultModelFor('audio')),
    status: asStatus(r.status),
    errorMessage: optionalString(r.errorMessage),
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

/** 按节点 type 规范化任意 config；非法则回落到空配置 */
export function normalizeNodeConfig(type: CanvasNodeKind, raw: unknown): WorkflowNodeConfig {
  const title = isRecord(raw) ? asString(raw.title, type) : type
  switch (type) {
    case 'text':
      return normalizeTextConfig(raw, title)
    case 'image':
      return normalizeImageConfig(raw, title)
    case 'video':
      return normalizeVideoConfig(raw, title)
    case 'audio':
      return normalizeAudioConfig(raw, title)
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

/** 仅允许 ImageNodeConfig 字段写入 data，避免胖袋子漂移 */
export function imageConfigToDataPatch(
  patch: Partial<Omit<ImageNodeConfig, 'kind'>>,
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
