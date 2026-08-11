import { mockDelay } from '../client'
import type { StoryboardSegment } from '@/types'
import mockData from '@/data/mock/storyboard-segments.json'

interface StoryboardMock {
  segments: StoryboardSegment[]
}

function resolveMockSegments(): StoryboardSegment[] {
  const raw = mockData as StoryboardMock | { default: StoryboardMock }
  const mock = 'segments' in raw && Array.isArray(raw.segments)
    ? raw
    : (raw as { default: StoryboardMock }).default
  const list = mock?.segments
  if (!Array.isArray(list) || !list.length) {
    throw new Error('storyboard mock segments empty')
  }
  return list
}

/**
 * 分镜片段服务 — 模拟后端按剧集返回列表（storyboard-segments.json）
 */
export const storyboardService = {
  async listSegments(episodeId: string): Promise<StoryboardSegment[]> {
    const source = resolveMockSegments()
    const cloned = structuredClone(source).map((s) => ({
      ...s,
      id: `${episodeId}_${s.id}`,
      thumb: s.thumb ?? null,
      videoUrl: s.videoUrl ?? null,
      assets: (s.assets ?? []).map((a) => ({
        ...a,
        thumb: a.thumb ?? null,
        role: a.role ?? 'asset',
        mediaType: a.mediaType ?? 'image',
      })),
      shots: (s.shots ?? []).map((sh, j) => ({
        ...sh,
        label: `${s.index}-${j + 1}`,
        content: (sh.content ?? []).map((c) => ({ ...c })),
      })),
    }))
    return mockDelay(cloned, 480)
  },
}
