/** 视频高清（超分）参数 */

export type VideoHdVersion = 'fast' | 'standard' | 'cinema'
export type VideoHdResolution = '720p' | '1080p' | '2k' | '4k'

export const VIDEO_HD_VERSIONS: readonly VideoHdVersion[] = ['fast', 'standard', 'cinema']

export const VIDEO_HD_RESOLUTIONS: readonly VideoHdResolution[] = [
  '720p',
  '1080p',
  '2k',
  '4k',
]

/** 各版本可用分辨率（对齐产品稿） */
export const VIDEO_HD_RESOLUTION_BY_VERSION: Record<
  VideoHdVersion,
  readonly VideoHdResolution[]
> = {
  fast: ['720p', '1080p', '2k', '4k'],
  standard: ['720p', '1080p', '2k'],
  cinema: ['2k', '4k'],
}

/** Mock 积分消耗（展示用） */
const CREDIT_TABLE: Record<VideoHdVersion, Partial<Record<VideoHdResolution, number>>> = {
  fast: { '720p': 12, '1080p': 22, '2k': 35, '4k': 47 },
  standard: { '720p': 28, '1080p': 48, '2k': 70 },
  cinema: { '2k': 100, '4k': 141 },
}

export function videoHdResolutionsFor(version: VideoHdVersion): readonly VideoHdResolution[] {
  return VIDEO_HD_RESOLUTION_BY_VERSION[version]
}

export function isVideoHdResolutionEnabled(
  version: VideoHdVersion,
  resolution: VideoHdResolution,
) {
  return VIDEO_HD_RESOLUTION_BY_VERSION[version].includes(resolution)
}

export function videoHdCreditCost(version: VideoHdVersion, resolution: VideoHdResolution) {
  return CREDIT_TABLE[version][resolution] ?? 0
}

export function defaultVideoHdResolution(version: VideoHdVersion): VideoHdResolution {
  const list = VIDEO_HD_RESOLUTION_BY_VERSION[version]
  return list[list.length - 1]!
}

export type VideoHdSubmitPayload = {
  version: VideoHdVersion
  resolution: VideoHdResolution
  creditCost: number
}
