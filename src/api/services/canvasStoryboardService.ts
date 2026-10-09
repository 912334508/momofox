import mockStoryboard from '@/data/mock/canvas-storyboard.json'
import { API_CONFIG, apiRequest, mockDelay } from '@/api/client'
import { normalizeStoryboardPayload } from '@/canvas/storyboardModel'
import type { CanvasStoryboardPayload } from '@/types/canvas'

export interface StoryboardGenerateInput {
  script: string
  scriptNodeId: string
  projectId?: string
  episodeId?: string
}

export const canvasStoryboardService = {
  /**
   * 从剧本生成分镜。
   * 原型走 mock：canvas-storyboard.json（与分镜.json 同结构）。
   * 对接后走分镜 generate，响应字段与该 JSON 一致。
   */
  async generate(input: StoryboardGenerateInput): Promise<CanvasStoryboardPayload> {
    if (API_CONFIG.useMock) {
      void input
      return mockDelay(normalizeStoryboardPayload(mockStoryboard), 1600)
    }
    const response = await apiRequest<unknown>('/storyboard/generate', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return normalizeStoryboardPayload(response)
  },
}
