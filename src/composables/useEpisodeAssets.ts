import { reactive } from 'vue'
import type { EpisodeAssetPack } from '@/types'

/** 按剧集缓存 AI 解析的资产列表（内存） */
const packs = reactive<Record<string, EpisodeAssetPack>>({})

export function useEpisodeAssets() {
  function getPack(episodeId: string): EpisodeAssetPack | null {
    return packs[episodeId] ?? null
  }

  function setPack(pack: EpisodeAssetPack) {
    packs[pack.episodeId] = pack
  }

  function clearPack(episodeId: string) {
    delete packs[episodeId]
  }

  return { getPack, setPack, clearPack }
}
