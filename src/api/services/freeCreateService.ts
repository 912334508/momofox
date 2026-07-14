import { API_CONFIG, apiRequest, mockDelay } from '../client'
import type { FreeChatAttachment, FreeChatMessage, FreeChatSession, FreeCreateMode } from '@/types'
import freeCreateData from '@/data/mock/free-create-chats.json'

interface FreeCreateChatsResponse {
  sessions: FreeChatSession[]
}

const MOCK_IMAGES = [
  'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=960&q=80',
  'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=960&q=80',
  'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=960&q=80',
]

const MOCK_VIDEO =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4'

function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function replyForMode(
  mode: FreeCreateMode,
  userText: string,
  userAttachments: FreeChatAttachment[],
): Pick<FreeChatMessage, 'content' | 'attachments'> {
  const hasImage = userAttachments.some((a) => a.kind === 'image')
  const hasVideo = userAttachments.some((a) => a.kind === 'video')
  const hasAudio = userAttachments.some((a) => a.kind === 'audio')
  const hasFile = userAttachments.some((a) => a.kind === 'file')

  if (mode === 'image') {
    return {
      content: '已根据描述生成概念图（模拟）。可继续改提示词或换模型。',
      attachments: [
        {
          id: uid('img'),
          kind: 'image',
          name: '生成图-A.jpg',
          url: MOCK_IMAGES[0],
          sizeLabel: '1.8 MB',
        },
        {
          id: uid('img'),
          kind: 'image',
          name: '生成图-B.jpg',
          url: MOCK_IMAGES[1],
          sizeLabel: '1.6 MB',
        },
      ],
    }
  }

  if (mode === 'video') {
    return {
      content: '短视频预览已生成（模拟）。可调整时长、比例后再次生成。',
      attachments: [
        {
          id: uid('vid'),
          kind: 'video',
          name: '生成视频-preview.mp4',
          url: MOCK_VIDEO,
          poster: MOCK_IMAGES[2],
          durationLabel: '0:05',
          sizeLabel: '7.2 MB',
        },
      ],
    }
  }

  if (mode === 'vision') {
    return {
      content: hasImage
        ? '识图结果（模拟）：主体清晰、环境偏夜景；风格关键词：电影感、潮湿反光、高对比。可直接复用到分镜提示词。'
        : '请先上传或引用一张图片，我才能做人物 / 场景 / 风格识别。',
    }
  }

  // chat
  const bits: string[] = []
  if (hasFile) bits.push('已读取你引用的文件')
  if (hasImage) bits.push('已参考附图')
  if (hasVideo) bits.push('已参考视频片段')
  if (hasAudio) bits.push('已对齐配乐节奏')
  const prefix = bits.length ? `${bits.join('，')}。` : ''

  return {
    content: `${prefix}（模拟回复）围绕「${userText.slice(0, 48) || '你的创作需求'}」：建议先定情绪主调，再写一场戏的动作与对白，最后补声音与镜头指令。需要我展开成完整剧本段落吗？`,
  }
}

/** 自由创作对话服务 — 当前以 mock 会话与模拟回复为主 */
export const freeCreateService = {
  async listSessions(): Promise<FreeChatSession[]> {
    if (API_CONFIG.useMock) {
      const data = freeCreateData as FreeCreateChatsResponse
      return mockDelay(
        data.sessions.map((s) => ({
          ...s,
          messages: s.messages.map((m) => ({ ...m, attachments: m.attachments?.map((a) => ({ ...a })) })),
        })),
      )
    }
    return apiRequest<FreeChatSession[]>('/free-create/sessions')
  },

  async mockReply(params: {
    mode: FreeCreateMode
    modelId: string
    userText: string
    userAttachments: FreeChatAttachment[]
  }): Promise<FreeChatMessage> {
    const payload = replyForMode(params.mode, params.userText, params.userAttachments)
    const message: FreeChatMessage = {
      id: uid('msg'),
      role: 'assistant',
      content: payload.content,
      attachments: payload.attachments,
      createdAt: Date.now(),
      status: 'done',
    }
    if (API_CONFIG.useMock) return mockDelay(message, 700 + Math.random() * 700)
    return apiRequest<FreeChatMessage>('/free-create/reply', {
      method: 'POST',
      body: JSON.stringify(params),
    })
  },
}
