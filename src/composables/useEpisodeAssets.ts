import { reactive } from 'vue'
import type { EpisodeAssetItem, EpisodeAssetPack, StoryboardAssetRef } from '@/types'
import { storyboardRefToOtherAsset } from '@/utils/episodeReferences'

/** 按剧集缓存资产列表（内存）— 其他资产对齐画布 image/audio/video，供分镜引用 */
const packs = reactive<Record<string, EpisodeAssetPack>>({})

function emptyPack(episodeId: string): EpisodeAssetPack {
  return {
    episodeId,
    title: '',
    characters: [],
    scenes: [],
    props: [],
    images: [],
    audios: [],
    videos: [],
    parsedAt: new Date().toISOString(),
  }
}

function otherListKey(
  category: EpisodeAssetItem['category'],
): 'images' | 'audios' | 'videos' | null {
  if (category === 'image') return 'images'
  if (category === 'audio') return 'audios'
  if (category === 'video') return 'videos'
  return null
}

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

  /** 写入其他资产（图片/音频/视频），与分镜引用同步 */
  function upsertOtherAsset(episodeId: string, item: EpisodeAssetItem) {
    const key = otherListKey(item.category)
    if (!key) return
    let pack = packs[episodeId]
    if (!pack) {
      pack = emptyPack(episodeId)
      packs[episodeId] = pack
    }
    const list = pack[key]
    const idx = list.findIndex((m) => m.id === item.id)
    if (idx >= 0) list[idx] = item
    else list.push(item)
  }

  function removeOtherAsset(episodeId: string, id: string) {
    const pack = packs[episodeId]
    if (!pack) return
    pack.images = pack.images.filter((m) => m.id !== id)
    pack.audios = pack.audios.filter((m) => m.id !== id)
    pack.videos = pack.videos.filter((m) => m.id !== id)
  }

  /** @deprecated 兼容旧名 → upsertOtherAsset */
  function upsertMaterial(episodeId: string, item: EpisodeAssetItem) {
    upsertOtherAsset(episodeId, item)
  }

  function removeMaterial(episodeId: string, id: string) {
    removeOtherAsset(episodeId, id)
  }

  /** 把分镜片段里零散的 reference 并入本集其他资产，避免旧数据丢失 */
  function mergeReferencesFromSegments(episodeId: string, refs: StoryboardAssetRef[]) {
    const pack = packs[episodeId]
    if (!pack) return
    const existing = new Set([
      ...pack.images.map((m) => m.id),
      ...pack.audios.map((m) => m.id),
      ...pack.videos.map((m) => m.id),
    ])
    for (const ref of refs) {
      if (ref.role !== 'reference') continue
      if (existing.has(ref.id)) continue
      upsertOtherAsset(episodeId, storyboardRefToOtherAsset(ref))
      existing.add(ref.id)
    }
  }

  return {
    getPack,
    setPack,
    clearPack,
    upsertOtherAsset,
    removeOtherAsset,
    upsertMaterial,
    removeMaterial,
    mergeReferencesFromSegments,
  }
}
