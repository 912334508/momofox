import { mockDelay } from '../client'
import type { StoryboardSegment } from '@/types'
import mockData from '@/data/mock/storyboard-segments.json'

interface StoryboardMock {
  segments: StoryboardSegment[]
}

/**
 * 分镜片段服务 — 模拟后端按剧集返回列表
 */
export const storyboardService = {
  async listSegments(episodeId: string): Promise<StoryboardSegment[]> {
    const mock = mockData as StoryboardMock
    return mockDelay(
      mock.segments.map((s) => ({
        ...s,
        id: `${episodeId}_${s.id}`,
        assets: s.assets.map((a) => ({ ...a })),
        shots: s.shots.map((sh) => ({
          ...sh,
          content: sh.content.map((c) => ({ ...c })),
        })),
      })),
      600,
    )
  },
}
