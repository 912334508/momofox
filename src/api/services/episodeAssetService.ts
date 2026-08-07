import { mockDelay } from '../client'
import type {
  AssetEditorDetail,
  AssetModelOption,
  AssetRatioOption,
  AssetStyleOption,
  EpisodeAssetItem,
  EpisodeAssetPack,
} from '@/types'
import mockAssets from '@/data/mock/episode-assets.json'
import editorData from '@/data/mock/asset-editor.json'

interface EpisodeAssetsMock {
  title: string
  characters: EpisodeAssetPack['characters']
  scenes: EpisodeAssetPack['scenes']
  props: EpisodeAssetPack['props']
  images: EpisodeAssetPack['images']
  audios: EpisodeAssetPack['audios']
  videos: EpisodeAssetPack['videos']
}

interface EditorMock {
  styles: AssetStyleOption[]
  models: AssetModelOption[]
  ratios: AssetRatioOption[]
  details: Record<string, Omit<AssetEditorDetail, 'assetId'>>
}

/**
 * 从剧本解析资产（角色 / 场景 / 道具 / 其他资产）
 * 当前为模拟 AI 解析，后续替换真实接口
 */
export const episodeAssetService = {
  async parseFromScript(episodeId: string, _scriptText?: string): Promise<EpisodeAssetPack> {
    const mock = mockAssets as EpisodeAssetsMock
    return mockDelay(
      {
        episodeId,
        title: mock.title,
        characters: mock.characters.map((c) => ({ ...c })),
        scenes: mock.scenes.map((s) => ({ ...s })),
        props: mock.props.map((p) => ({ ...p })),
        images: (mock.images ?? []).map((m) => ({ ...m })),
        audios: (mock.audios ?? []).map((m) => ({ ...m })),
        videos: (mock.videos ?? []).map((m) => ({ ...m })),
        parsedAt: new Date().toISOString(),
      },
      1000,
    )
  },

  getStyles(): AssetStyleOption[] {
    return (editorData as EditorMock).styles
  },

  getModels(): AssetModelOption[] {
    return (editorData as EditorMock).models
  },

  getRatios(): AssetRatioOption[] {
    return (editorData as EditorMock).ratios
  },

  /** AI 预填的资产编辑详情（提示词等） */
  async getEditorDetail(
    asset: EpisodeAssetItem,
    episodeName: string,
  ): Promise<AssetEditorDetail> {
    const mock = editorData as EditorMock
    const preset = mock.details[asset.id]
    const fallbackPrompt =
      asset.category === 'scene'
        ? `${asset.name}场景设定。水平平视广角，武侠写实摄影风格，光影层次清晰，建筑与氛围细节完整。`
        : asset.category === 'prop'
          ? `${asset.name}道具设定特写，纯净背景，材质与细节清晰，写实质感。`
          : `${asset.name}角色全身设定图，平视构图，面部与服饰细节完整，武侠写实摄影风格。`

    return mockDelay(
      {
        assetId: asset.id,
        lookTitle: preset?.lookTitle ?? `${asset.name}-基础形象`,
        episodeLabel: preset?.episodeLabel ?? `出现集数：${episodeName}`,
        prompt: preset?.prompt ?? fallbackPrompt,
        styleId: preset?.styleId ?? 'wuxia_photo',
        modelId: preset?.modelId ?? 'anycook',
        ratioId: preset?.ratioId ?? (asset.category === 'character' ? '9_16_3k' : '16_9_3k'),
      },
      280,
    )
  },

  /** 模拟提交生成 */
  async generate(_payload: {
    assetId: string
    task?: string
    prompt: string
    styleId: string
    customStyle?: string
    modelId: string
    ratioId: string
    count: number
  }): Promise<{ ok: true; jobId: string }> {
    return mockDelay({ ok: true as const, jobId: `job_${Date.now()}` }, 900)
  },
}
