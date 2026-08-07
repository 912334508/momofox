import type { EpisodeAssetItem, EpisodeOtherAssetKind, StoryboardAssetRef } from '@/types'

/** 其他资产（画布 image/audio/video）↔ 分镜引用条互转 */

export function otherAssetToStoryboardRef(item: EpisodeAssetItem): StoryboardAssetRef {
  const mediaType: EpisodeOtherAssetKind =
    item.mediaType ??
    (item.category === 'audio' || item.category === 'video' || item.category === 'image'
      ? item.category
      : 'image')
  return {
    id: item.id,
    name: item.name,
    thumb: item.cover,
    kind: 'other',
    role: 'reference',
    mediaType,
    src: item.src ?? (mediaType === 'image' ? item.cover : null),
  }
}

/** @deprecated 使用 otherAssetToStoryboardRef */
export function materialToStoryboardRef(item: EpisodeAssetItem): StoryboardAssetRef {
  return otherAssetToStoryboardRef(item)
}

export function storyboardRefToOtherAsset(asset: StoryboardAssetRef): EpisodeAssetItem {
  const mediaType: EpisodeOtherAssetKind = asset.mediaType ?? 'image'
  return {
    id: asset.id,
    name: asset.name,
    category: mediaType,
    cover: asset.thumb,
    badge: mediaType === 'video' ? '视频' : mediaType === 'audio' ? '音频' : '图片',
    lookCount: 1,
    pendingCount: 0,
    mediaType,
    src: asset.src ?? null,
  }
}

/** @deprecated 使用 storyboardRefToOtherAsset */
export function storyboardRefToMaterial(asset: StoryboardAssetRef): EpisodeAssetItem {
  return storyboardRefToOtherAsset(asset)
}

export function createOtherAssetFromFile(file: File): EpisodeAssetItem {
  const mediaType: EpisodeOtherAssetKind = file.type.startsWith('video')
    ? 'video'
    : file.type.startsWith('audio')
      ? 'audio'
      : 'image'
  const url = URL.createObjectURL(file)
  return {
    id: `other_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    category: mediaType,
    cover: mediaType === 'image' ? url : null,
    badge: mediaType === 'video' ? '视频' : mediaType === 'audio' ? '音频' : '图片',
    lookCount: 1,
    pendingCount: 0,
    mediaType,
    src: url,
  }
}

/** @deprecated 使用 createOtherAssetFromFile */
export function createMaterialFromFile(file: File): EpisodeAssetItem {
  return createOtherAssetFromFile(file)
}
