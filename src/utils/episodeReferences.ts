import type { EpisodeAssetItem, StoryboardAssetRef } from '@/types'

/** 参考主体（assets.materials）↔ 分镜引用条互转 */

export function materialToStoryboardRef(item: EpisodeAssetItem): StoryboardAssetRef {
  const mediaType = item.mediaType ?? 'image'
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

export function storyboardRefToMaterial(asset: StoryboardAssetRef): EpisodeAssetItem {
  const mediaType = asset.mediaType ?? 'image'
  return {
    id: asset.id,
    name: asset.name,
    category: 'material',
    cover: asset.thumb,
    badge: mediaType === 'video' ? '视频' : mediaType === 'audio' ? '音频' : '图片',
    lookCount: 1,
    pendingCount: 0,
    mediaType,
    src: asset.src ?? null,
  }
}

export function createMaterialFromFile(file: File): EpisodeAssetItem {
  const mediaType: NonNullable<EpisodeAssetItem['mediaType']> = file.type.startsWith('video')
    ? 'video'
    : file.type.startsWith('audio')
      ? 'audio'
      : 'image'
  const url = URL.createObjectURL(file)
  return {
    id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    category: 'material',
    cover: mediaType === 'image' ? url : null,
    badge: mediaType === 'video' ? '视频' : mediaType === 'audio' ? '音频' : '图片',
    lookCount: 1,
    pendingCount: 0,
    mediaType,
    src: url,
  }
}
