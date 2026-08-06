/** 视频截取 · 参数与工具方法 */

export type VideoClipSubmitPayload = {
  /** 选中区间起点（秒） */
  startSec: number
  /** 选中区间终点（秒） */
  endSec: number
  /** 选区时长（秒） */
  durationSec: number
  /** 源视频总长（秒） */
  sourceDurationSec: number
}

export const VIDEO_CLIP_MIN_DURATION = 0.5
export const VIDEO_CLIP_FILMSTRIP_COUNT = 16

export function formatClipClock(sec: number, withTenth = false) {
  if (!Number.isFinite(sec) || sec < 0) return withTenth ? '00:00.0' : '00:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  const base = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  if (!withTenth) return base
  const tenth = Math.floor((sec % 1) * 10)
  return `${base}.${tenth}`
}

/** 区间徽章：随选区拖动更新（含 0.1s 精度） */
export function formatClipRange(start: number, end: number) {
  return `${formatClipClock(start, true)}-${formatClipClock(end, true)}`
}

export function formatClipDuration(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return '0s'
  const rounded = Math.round(sec * 10) / 10
  return Number.isInteger(rounded) ? `${rounded}s` : `${rounded.toFixed(1)}s`
}

/**
 * 精确 seek，等 seeked（或超时）后再播放，避免「点播放无反应」。
 */
export function seekVideoElement(
  video: HTMLVideoElement,
  time: number,
  timeoutMs = 400,
): Promise<void> {
  const d = Number.isFinite(video.duration) ? video.duration : 0
  const t = Math.min(Math.max(time, 0), Math.max(d > 0 ? d - 0.04 : time, 0))
  if (!Number.isFinite(t)) return Promise.resolve()
  if (Math.abs((video.currentTime || 0) - t) < 0.035) return Promise.resolve()

  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      video.removeEventListener('seeked', finish)
      window.clearTimeout(tid)
      resolve()
    }
    video.addEventListener('seeked', finish)
    const tid = window.setTimeout(finish, timeoutMs)
    try {
      video.currentTime = t
    } catch {
      finish()
    }
  })
}

export function clampClipRange(
  start: number,
  end: number,
  duration: number,
  minLen = VIDEO_CLIP_MIN_DURATION,
): { start: number; end: number } {
  const d = Math.max(duration, 0)
  const min = Math.min(minLen, d || minLen)
  let s = Math.min(Math.max(start, 0), Math.max(d - min, 0))
  let e = Math.min(Math.max(end, s + min), d || min)
  if (e - s < min) {
    e = Math.min(s + min, d || min)
    s = Math.max(e - min, 0)
  }
  if (!Number.isFinite(s)) s = 0
  if (!Number.isFinite(e)) e = min
  return { start: s, end: e }
}

/** 拖拽位移 → 时间差；轨道宽为 0 时返回 0，避免 Infinity 打爆布局 */
export function trackDeltaTime(
  clientX: number,
  originX: number,
  trackWidth: number,
  totalDuration: number,
): number {
  if (!(trackWidth > 1) || !(totalDuration > 0)) return 0
  const dt = ((clientX - originX) / trackWidth) * totalDuration
  return Number.isFinite(dt) ? dt : 0
}

/**
 * 将高频 pointermove 合并到每帧最多一次状态写入，避免 Vue 重渲染拖垮弹窗。
 */
export function createFrameScheduler() {
  let raf = 0
  let pending: (() => void) | null = null

  const run = () => {
    raf = 0
    const fn = pending
    pending = null
    fn?.()
  }

  return {
    schedule(fn: () => void) {
      pending = fn
      if (raf) return
      raf = requestAnimationFrame(run)
    },
    flush() {
      if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
      const fn = pending
      pending = null
      fn?.()
    },
    cancel() {
      if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
      pending = null
    },
  }
}

/**
 * 节流 video.currentTime 写入：拖动中约 100ms 一次，结束时再 flush。
 * 连续 seek 是时间轴拖拽卡死 / 崩溃的首要原因。
 */
export function createThrottledVideoSeek(
  getVideo: () => HTMLVideoElement | null | undefined,
  opts?: { minIntervalMs?: number; minDeltaSec?: number },
) {
  const minInterval = opts?.minIntervalMs ?? 100
  const minDelta = opts?.minDeltaSec ?? 0.05
  let pending: number | null = null
  let raf = 0
  let timer = 0
  let lastAt = 0

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer)
      timer = 0
    }
  }
  const clearRaf = () => {
    if (raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }

  const apply = (time: number, force = false) => {
    const v = getVideo()
    if (!v) return
    const d = Number.isFinite(v.duration) ? v.duration : 0
    const next = Math.min(Math.max(time, 0), Math.max(d > 0 ? d - 0.04 : time, 0))
    if (!Number.isFinite(next)) return
    if (!force && Math.abs((v.currentTime || 0) - next) < minDelta) return
    if (!force && v.seeking) {
      pending = next
      schedule(minInterval)
      return
    }
    try {
      v.currentTime = next
      lastAt = performance.now()
    } catch {
      /* ignore */
    }
  }

  function schedule(delayMs = 0) {
    if (delayMs > 0) {
      if (timer) return
      timer = window.setTimeout(() => {
        timer = 0
        flushPending()
      }, delayMs)
      return
    }
    if (raf || timer) return
    raf = requestAnimationFrame(() => {
      raf = 0
      flushPending()
    })
  }

  function flushPending(force = false) {
    const t = pending
    if (t == null) return
    const elapsed = performance.now() - lastAt
    if (!force && elapsed < minInterval) {
      schedule(minInterval - elapsed)
      return
    }
    pending = null
    apply(t, force)
  }

  return {
    seek(time: number) {
      if (!Number.isFinite(time)) return
      pending = time
      schedule()
    },
    flush() {
      clearRaf()
      clearTimer()
      const t = pending
      pending = null
      if (t != null) {
        lastAt = 0
        apply(t, true)
      }
    },
    cancel() {
      clearRaf()
      clearTimer()
      pending = null
    },
  }
}

/**
 * 从视频均匀抽帧做胶片条预览。
 * 跨域失败时返回占位色条。
 */
export async function buildFilmstripFrames(
  url: string,
  count = VIDEO_CLIP_FILMSTRIP_COUNT,
): Promise<{ frames: string[]; duration: number }> {
  if (!url) return { frames: [], duration: 0 }

  const video = document.createElement('video')
  video.crossOrigin = 'anonymous'
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'

  try {
    await new Promise<void>((resolve, reject) => {
      const ok = () => {
        cleanup()
        resolve()
      }
      const fail = () => {
        cleanup()
        reject(new Error('load failed'))
      }
      const cleanup = () => {
        video.removeEventListener('loadeddata', ok)
        video.removeEventListener('error', fail)
      }
      video.addEventListener('loadeddata', ok)
      video.addEventListener('error', fail)
      video.src = url
    })

    const duration = Number.isFinite(video.duration) ? video.duration : 0
    if (duration <= 0) return { frames: [], duration: 0 }

    const w = Math.min(video.videoWidth || 160, 160)
    const h = Math.min(video.videoHeight || 90, 90)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return { frames: placeholderFrames(count), duration }

    const frames: string[] = []
    const n = Math.max(count, 2)
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * Math.max(duration - 0.05, 0)
      await seekVideo(video, t)
      try {
        ctx.drawImage(video, 0, 0, w, h)
        frames.push(canvas.toDataURL('image/jpeg', 0.72))
      } catch {
        frames.push(placeholderFrame(i, n))
      }
    }
    return { frames, duration }
  } catch {
    return { frames: placeholderFrames(count), duration: 0 }
  } finally {
    video.removeAttribute('src')
    video.load()
  }
}

function seekVideo(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked)
      resolve()
    }
    video.addEventListener('seeked', onSeeked)
    const d = Number.isFinite(video.duration) ? video.duration : 0
    video.currentTime = Math.min(Math.max(time, 0.04), Math.max(d - 0.04, 0.04))
    // 部分浏览器 already at target 不触发 seeked
    window.setTimeout(() => {
      video.removeEventListener('seeked', onSeeked)
      resolve()
    }, 280)
  })
}

function placeholderFrame(i: number, n: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 120
  canvas.height = 68
  const ctx = canvas.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 120, 68)
  const t = i / Math.max(n - 1, 1)
  g.addColorStop(0, `hsl(${220 + t * 40}, 18%, ${28 + t * 12}%)`)
  g.addColorStop(1, `hsl(${240 + t * 20}, 22%, ${18 + t * 10}%)`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 120, 68)
  return canvas.toDataURL('image/jpeg', 0.8)
}

function placeholderFrames(count: number) {
  return Array.from({ length: count }, (_, i) => placeholderFrame(i, count))
}
