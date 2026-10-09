/**
 * 画布分镜文档。
 * 结构对齐分镜 generate 响应 / canvas-storyboard.json：
 * 剧集 → 场次(segment) → 镜头(shot)。
 * 场次、镜头各自带 videoUrl，便于之后按场或按镜头生成视频。
 */
import type {
  CanvasStoryboardAsset,
  CanvasStoryboardEpisode,
  CanvasStoryboardMention,
  CanvasStoryboardPayload,
  CanvasStoryboardSegment,
  CanvasStoryboardShot,
  CanvasStoryboardVideoTarget,
} from '@/types/canvas'

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback
}

function asNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function optionalString(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined
}

function asVideoUrl(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

let seq = 0

export function storyboardUid(prefix: string): string {
  seq += 1
  return `${prefix}-${Date.now().toString(36)}-${seq.toString(36)}`
}

function asMention(raw: unknown): CanvasStoryboardMention | null {
  if (!isRecord(raw)) return null
  const name = asString(raw.name || raw.label).trim()
  const id = asString(raw.id, name).trim()
  if (!id && !name) return null
  return {
    id: id || name,
    name: name || id,
    kind: optionalString(raw.kind),
  }
}

function asAsset(raw: unknown): CanvasStoryboardAsset | null {
  if (!isRecord(raw)) return null
  const name = asString(raw.name).trim()
  const id = asString(raw.id, name).trim()
  if (!id && !name) return null
  return {
    id: id || name,
    name: name || id,
    thumb: typeof raw.thumb === 'string' ? raw.thumb : null,
    kind: optionalString(raw.kind),
    role: optionalString(raw.role),
    mediaType: optionalString(raw.mediaType),
  }
}

function shotDurationSum(shots: CanvasStoryboardShot[]): number {
  return shots.reduce((sum, shot) => sum + Math.max(0, shot.durationSec || 0), 0)
}

function asShot(raw: unknown, index: number): CanvasStoryboardShot | null {
  if (!isRecord(raw)) return null
  const label = asString(raw.label, String(index + 1)).trim() || String(index + 1)
  const mentions = Array.isArray(raw.mentions)
    ? raw.mentions
        .map(asMention)
        .filter((item): item is CanvasStoryboardMention => !!item)
    : []
  return {
    id: asString(raw.id, storyboardUid('sh')),
    label,
    title: asString(raw.title).trim(),
    durationSec: Math.max(0, asNumber(raw.durationSec ?? raw.duration, 0)),
    camera: asString(raw.camera),
    prompt: asString(raw.prompt),
    mentions,
    videoUrl: asVideoUrl(raw.videoUrl),
  }
}

function asSegment(raw: unknown, index: number): CanvasStoryboardSegment | null {
  if (!isRecord(raw)) return null
  const shots = Array.isArray(raw.shots)
    ? raw.shots
        .map((shot, shotIndex) => asShot(shot, shotIndex))
        .filter((shot): shot is CanvasStoryboardShot => !!shot)
    : []
  const assets = Array.isArray(raw.assets)
    ? raw.assets
        .map(asAsset)
        .filter((asset): asset is CanvasStoryboardAsset => !!asset)
    : []
  return {
    id: asString(raw.id, storyboardUid('seg')),
    index: Math.max(1, asNumber(raw.index, index + 1)),
    title: asString(raw.title).trim(),
    sceneLabel: asString(raw.sceneLabel),
    durationSec: shots.length
      ? shotDurationSum(shots)
      : Math.max(0, asNumber(raw.durationSec ?? raw.duration, 0)),
    videoUrl: asVideoUrl(raw.videoUrl),
    assets,
    shots,
  }
}

function asEpisode(raw: unknown, index: number): CanvasStoryboardEpisode | null {
  if (!isRecord(raw)) return null
  const segments = Array.isArray(raw.segments)
    ? raw.segments
        .map((segment, segmentIndex) => asSegment(segment, segmentIndex))
        .filter((segment): segment is CanvasStoryboardSegment => !!segment)
    : []
  return {
    episodeNo: Math.max(1, asNumber(raw.episodeNo, index + 1)),
    name: asString(raw.name).trim(),
    segments: reindexSegments(segments),
  }
}

function unwrapPayload(raw: unknown): Record<string, unknown> {
  if (!isRecord(raw)) return {}
  if (Array.isArray(raw.episodes)) return raw
  if (isRecord(raw.data) && Array.isArray(raw.data.episodes)) return raw.data
  if (isRecord(raw.storyboard) && Array.isArray(raw.storyboard.episodes)) return raw.storyboard
  return raw
}

export function emptyStoryboard(): CanvasStoryboardPayload {
  return { projectName: '', episodes: [] }
}

/** 接受 generate 响应、mock JSON，或已经嵌在节点 config 里的 storyboard */
export function normalizeStoryboardPayload(raw: unknown): CanvasStoryboardPayload {
  const record = unwrapPayload(raw)
  const episodes = Array.isArray(record.episodes)
    ? record.episodes
        .map((episode, index) => asEpisode(episode, index))
        .filter((episode): episode is CanvasStoryboardEpisode => !!episode)
    : []
  const revision = asNumber(record.revision, 0)
  return {
    projectName: asString(record.projectName).trim(),
    episodes,
    revision: revision > 0 ? revision : undefined,
    updatedAt: optionalString(record.updatedAt),
  }
}

export function normalizeStoryboardVideoTarget(raw: unknown): CanvasStoryboardVideoTarget | undefined {
  if (!isRecord(raw)) return undefined
  const segmentId = asString(raw.segmentId).trim()
  if (!segmentId) return undefined
  if (raw.scope === 'shot') {
    const shotId = asString(raw.shotId).trim()
    if (!shotId) return undefined
    return { scope: 'shot', segmentId, shotId }
  }
  if (raw.scope === 'scene') return { scope: 'scene', segmentId }
  return undefined
}

export function storyboardCounts(payload: CanvasStoryboardPayload): { scenes: number; shots: number } {
  let scenes = 0
  let shots = 0
  for (const episode of payload.episodes) {
    scenes += episode.segments.length
    for (const segment of episode.segments) shots += segment.shots.length
  }
  return { scenes, shots }
}

/** 介绍行用的剧名：单集用集名，多集用项目名 */
export interface StoryboardShotOut {
  id: string
  /** 分镜名称：标题优先，否则用镜头编号 */
  name: string
  prompt: string
  durationSec: number
}

/** 按分镜列表从上到下的顺序展开，一条镜头对应一个下游视频 */
export function listStoryboardShotOuts(
  payload: CanvasStoryboardPayload | undefined,
): StoryboardShotOut[] {
  if (!payload) return []
  const list: StoryboardShotOut[] = []
  for (const episode of payload.episodes) {
    for (const segment of episode.segments) {
      for (const shot of segment.shots) {
        list.push({
          id: shot.id,
          name: shot.title.trim() || shot.label.trim() || shot.id,
          prompt: shot.prompt,
          durationSec: shot.durationSec,
        })
      }
    }
  }
  return list
}

/** 写入视频提示词前，把旁白/对白记号收成正文 */
export function storyboardPromptForVideo(prompt: string, narration: string): string {
  return prompt
    .replace(/\{\s*\}[（(]\s*旁白\s*[）)]/g, narration)
    .replace(/[（(]\s*旁白\s*[）)]/g, narration)
    .replace(/\{([^{}]*)\}/g, (_match, inner: string) => inner.trim())
    .trim()
}

export function storyboardHeadline(payload: CanvasStoryboardPayload, fallback: string): string {
  if (payload.episodes.length === 1) {
    return payload.episodes[0]?.name.trim() || payload.projectName.trim() || fallback
  }
  return payload.projectName.trim() || payload.episodes[0]?.name.trim() || fallback
}

export function reindexSegments(segments: CanvasStoryboardSegment[]): CanvasStoryboardSegment[] {
  return segments.map((segment, index) => ({
    ...segment,
    index: index + 1,
    durationSec: segment.shots.length ? shotDurationSum(segment.shots) : segment.durationSec,
  }))
}

export function createStoryboardShot(label: string): CanvasStoryboardShot {
  return {
    id: storyboardUid('sh'),
    label,
    title: '',
    durationSec: 4,
    camera: '',
    prompt: '',
    mentions: [],
    videoUrl: null,
  }
}

export function createStoryboardSegment(index: number, title: string): CanvasStoryboardSegment {
  return {
    id: storyboardUid('seg'),
    index,
    title,
    sceneLabel: '',
    durationSec: 4,
    videoUrl: null,
    assets: [],
    shots: [createStoryboardShot(`${index}-1`)],
  }
}

function mapEpisodes(
  payload: CanvasStoryboardPayload,
  mapper: (episode: CanvasStoryboardEpisode) => CanvasStoryboardEpisode,
): CanvasStoryboardPayload {
  return { ...payload, episodes: payload.episodes.map(mapper) }
}

export function addStoryboardSegment(
  payload: CanvasStoryboardPayload,
  title: string,
  episodeNo?: number,
): CanvasStoryboardPayload {
  if (!payload.episodes.length) {
    const segment = createStoryboardSegment(1, title)
    return {
      ...payload,
      episodes: [{ episodeNo: 1, name: payload.projectName || title, segments: [segment] }],
    }
  }
  const targetNo = episodeNo ?? payload.episodes[0]?.episodeNo
  return mapEpisodes(payload, (episode) => {
    if (episode.episodeNo !== targetNo) return episode
    const next = createStoryboardSegment(episode.segments.length + 1, title)
    return { ...episode, segments: reindexSegments([...episode.segments, next]) }
  })
}

export function removeStoryboardSegment(
  payload: CanvasStoryboardPayload,
  segmentId: string,
): CanvasStoryboardPayload {
  return mapEpisodes(payload, (episode) => ({
    ...episode,
    segments: reindexSegments(episode.segments.filter((segment) => segment.id !== segmentId)),
  }))
}

export function patchStoryboardSegment(
  payload: CanvasStoryboardPayload,
  segmentId: string,
  patch: Partial<Pick<CanvasStoryboardSegment, 'title' | 'sceneLabel'>>,
): CanvasStoryboardPayload {
  return mapEpisodes(payload, (episode) => ({
    ...episode,
    segments: episode.segments.map((segment) =>
      segment.id === segmentId ? { ...segment, ...patch } : segment,
    ),
  }))
}

export function addStoryboardShot(
  payload: CanvasStoryboardPayload,
  segmentId: string,
): CanvasStoryboardPayload {
  return mapEpisodes(payload, (episode) => ({
    ...episode,
    segments: reindexSegments(
      episode.segments.map((segment) => {
        if (segment.id !== segmentId) return segment
        const label = `${segment.index}-${segment.shots.length + 1}`
        return { ...segment, shots: [...segment.shots, createStoryboardShot(label)] }
      }),
    ),
  }))
}

export function removeStoryboardShot(
  payload: CanvasStoryboardPayload,
  segmentId: string,
  shotId: string,
): CanvasStoryboardPayload {
  return mapEpisodes(payload, (episode) => ({
    ...episode,
    segments: reindexSegments(
      episode.segments.map((segment) =>
        segment.id === segmentId
          ? { ...segment, shots: segment.shots.filter((shot) => shot.id !== shotId) }
          : segment,
      ),
    ),
  }))
}

export function patchStoryboardShot(
  payload: CanvasStoryboardPayload,
  segmentId: string,
  shotId: string,
  patch: Partial<Pick<CanvasStoryboardShot, 'label' | 'title' | 'camera' | 'prompt' | 'durationSec'>>,
): CanvasStoryboardPayload {
  return mapEpisodes(payload, (episode) => ({
    ...episode,
    segments: reindexSegments(
      episode.segments.map((segment) => {
        if (segment.id !== segmentId) return segment
        return {
          ...segment,
          shots: segment.shots.map((shot) => (shot.id === shotId ? { ...shot, ...patch } : shot)),
        }
      }),
    ),
  }))
}

export type StoryboardPromptPart =
  | { type: 'text'; text: string }
  | { type: 'mention'; name: string }
  | { type: 'dialogue'; text: string }
  | { type: 'narration' }

const PROMPT_RE = /@([\u4e00-\u9fa5A-Za-z0-9_·]{1,24})|\{([^{}]*)\}|（旁白）|\(旁白\)/g

/** 把镜头 prompt 拆成正文 / @角色 / 对白 / 旁白，避免整段糊在一起 */
export function splitStoryboardPrompt(prompt: string): StoryboardPromptPart[] {
  const parts: StoryboardPromptPart[] = []
  let last = 0
  for (const match of prompt.matchAll(PROMPT_RE)) {
    const index = match.index ?? 0
    if (index > last) parts.push({ type: 'text', text: prompt.slice(last, index) })
    if (match[1]) parts.push({ type: 'mention', name: match[1] })
    else if (match[2] != null) {
      const text = match[2].trim()
      if (text) parts.push({ type: 'dialogue', text })
    } else parts.push({ type: 'narration' })
    last = index + match[0].length
  }
  if (last < prompt.length) parts.push({ type: 'text', text: prompt.slice(last) })
  return parts.filter((part) => part.type !== 'text' || part.text.length > 0)
}
