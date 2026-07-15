import { reactive } from 'vue'
import type { EpisodeAssetItem, EpisodeAssetPack, StoryboardAssetRef } from '@/types'
import { storyboardRefToMaterial } from '@/utils/episodeReferences'

/** 按剧集缓存 AI 解析的资产列表（内存）— materials 即「参考主体」，与分镜编辑双向同步 */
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

  function upsertMaterial(episodeId: string, item: EpisodeAssetItem) {
    let pack = packs[episodeId]
    if (!pack) {
      packs[episodeId] = {
        episodeId,
        title: '',
        characters: [],
        scenes: [],
        props: [],
        materials: [item],
        parsedAt: new Date().toISOString(),
      }
      return
    }
    const idx = pack.materials.findIndex((m) => m.id === item.id)
    if (idx >= 0) pack.materials[idx] = item
    else pack.materials.push(item)
  }

  function removeMaterial(episodeId: string, id: string) {
    const pack = packs[episodeId]
    if (!pack) return
    pack.materials = pack.materials.filter((m) => m.id !== id)
  }

  /** 把分镜片段里零散的 reference 并入本集 materials，避免旧数据丢失 */
  function mergeReferencesFromSegments(
    episodeId: string,
    refs: StoryboardAssetRef[],
  ) {
    const pack = packs[episodeId]
    if (!pack) return
    for (const ref of refs) {
      if (ref.role !== 'reference') continue
      if (pack.materials.some((m) => m.id === ref.id)) continue
      pack.materials.push(storyboardRefToMaterial(ref))
    }
  }

  return {
    getPack,
    setPack,
    clearPack,
    upsertMaterial,
    removeMaterial,
    mergeReferencesFromSegments,
  }
}
