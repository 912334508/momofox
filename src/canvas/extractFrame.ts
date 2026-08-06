/** 从视频 URL 截取一帧为 data URL（jpeg） */

export type ExtractFrameMode = 'first' | 'last' | 'current'

function seekVideo(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve, reject) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked)
      video.removeEventListener('error', onError)
      resolve()
    }
    const onError = () => {
      video.removeEventListener('seeked', onSeeked)
      video.removeEventListener('error', onError)
      reject(new Error('seek failed'))
    }
    video.addEventListener('seeked', onSeeked)
    video.addEventListener('error', onError)
    const d = Number.isFinite(video.duration) ? video.duration : 0
    const t = Math.min(Math.max(time, 0.04), Math.max(d - 0.05, 0.04))
    if (Math.abs(video.currentTime - t) < 0.01) {
      video.removeEventListener('seeked', onSeeked)
      video.removeEventListener('error', onError)
      resolve()
      return
    }
    video.currentTime = t
  })
}

function loadVideo(url: string) {
  return new Promise<HTMLVideoElement>((resolve, reject) => {
    const video = document.createElement('video')
    video.crossOrigin = 'anonymous'
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    const onReady = () => {
      video.removeEventListener('loadeddata', onReady)
      video.removeEventListener('error', onError)
      resolve(video)
    }
    const onError = () => {
      video.removeEventListener('loadeddata', onReady)
      video.removeEventListener('error', onError)
      reject(new Error('video load failed'))
    }
    video.addEventListener('loadeddata', onReady)
    video.addEventListener('error', onError)
    video.src = url
  })
}

function drawFrameToDataUrl(video: HTMLVideoElement) {
  const w = video.videoWidth || 1280
  const h = video.videoHeight || 720
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  ctx.drawImage(video, 0, 0, w, h)
  return canvas.toDataURL('image/jpeg', 0.92)
}

/** 无跨域截帧能力时的兜底占位图 */
export function mockExtractedFrameDataUrl(label: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 720
  const ctx = canvas.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 1280, 720)
  g.addColorStop(0, '#1e2330')
  g.addColorStop(1, '#2a3140')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1280, 720)
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.font = '600 42px system-ui, sans-serif'
  ctx.fillText(label, 48, 88)
  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.font = '28px system-ui, sans-serif'
  ctx.fillText('mock frame', 48, 140)
  return canvas.toDataURL('image/jpeg', 0.9)
}

/**
 * 截取视频帧。
 * @param currentTimeSec 「截当前帧」优先使用；缺省用视频中点
 */
export async function captureVideoFrame(
  url: string,
  mode: ExtractFrameMode,
  currentTimeSec?: number,
): Promise<string> {
  const video = await loadVideo(url)
  try {
    const duration = Number.isFinite(video.duration) ? video.duration : 0
    let time = 0.05
    if (mode === 'last') time = Math.max(duration - 0.08, 0.05)
    else if (mode === 'current') {
      time =
        currentTimeSec != null && Number.isFinite(currentTimeSec)
          ? currentTimeSec
          : duration > 0
            ? duration * 0.5
            : 0.05
    }
    await seekVideo(video, time)
    return drawFrameToDataUrl(video)
  } finally {
    video.removeAttribute('src')
    video.load()
  }
}

export async function captureVideoFrameSafe(
  url: string,
  mode: ExtractFrameMode,
  fallbackLabel: string,
  currentTimeSec?: number,
): Promise<string> {
  try {
    return await captureVideoFrame(url, mode, currentTimeSec)
  } catch {
    return mockExtractedFrameDataUrl(fallbackLabel)
  }
}
