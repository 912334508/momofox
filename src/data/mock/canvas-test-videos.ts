export interface CanvasTestVideo {
  id: string
  /** 展示 / 节点标题用 */
  title: string
  url: string
  /** 可选封面 */
  poster?: string
  /** 大致时长（秒），仅供 mock 元数据 */
  durationSec?: number
}

/**
 * 研发阶段固定测试视频：稳定可访问的公开样片。
 */
export const CANVAS_TEST_VIDEOS: readonly CanvasTestVideo[] = [
  {
    id: 'xgplayer-demo',
    title: 'XGPlayer Demo',
    url: 'https://sf1-cdn-tos.huoshanstatic.com/obj/media-fe/xgplayer_doc_video/mp4/xgplayer-demo-360p.mp4',
    durationSec: 60,
  },
  {
    id: 'w3schools-movie',
    title: 'W3Schools Movie',
    url: 'https://www.w3schools.com/html/movie.mp4',
    durationSec: 13,
  },
  {
    id: 'liulangdiqiu-av1',
    title: '流浪地球 AV1',
    url: 'https://bdcloud-player-new.cdn.bcebos.com/testvideo/mp4/av1/1080p/liulangdiqiu-av1-1080-faststart.mp4',
    durationSec: 60,
  },
]

export function randomCanvasTestVideo(excludeUrl?: string): CanvasTestVideo {
  const candidates = excludeUrl
    ? CANVAS_TEST_VIDEOS.filter((v) => v.url !== excludeUrl)
    : CANVAS_TEST_VIDEOS
  const pool = candidates.length ? candidates : CANVAS_TEST_VIDEOS
  return pool[Math.floor(Math.random() * pool.length)]!
}

export function canvasTestVideoById(id: string): CanvasTestVideo | undefined {
  return CANVAS_TEST_VIDEOS.find((v) => v.id === id)
}
