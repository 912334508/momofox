<script setup lang="ts">
/**
 * 视频节点 · 截取弹窗
 * 胶片时间轴 + 选区把手，输出 start/end 供后续上传服务端截取
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  VIDEO_CLIP_MIN_DURATION,
  buildFilmstripFrames,
  clampClipRange,
  createFrameScheduler,
  createThrottledVideoSeek,
  formatClipClock,
  formatClipDuration,
  formatClipRange,
  seekVideoElement,
  trackDeltaTime,
  type VideoClipSubmitPayload,
} from '@/canvas/videoClip'

const props = defineProps<{
  open: boolean
  videoUrl: string
  poster?: string
  submitting?: boolean
}>()

const emit = defineEmits<{
  close: []
  submit: [payload: VideoClipSubmitPayload]
}>()

const { t } = useI18n()

const previewRef = ref<HTMLVideoElement | null>(null)
const trackRef = ref<HTMLElement | null>(null)

const frames = ref<string[]>([])
const duration = ref(0)
const loadingStrip = ref(false)
const startSec = ref(0)
const endSec = ref(5)
const playheadSec = ref(0)
const playing = ref(false)

type DragKind = 'start' | 'end' | 'range' | 'playhead' | null
const dragKind = ref<DragKind>(null)
const dragOriginX = ref(0)
const dragStartAt = ref(0)
const dragEndAt = ref(0)
const dragPlayheadAt = ref(0)
/** 指针按下时锁定轨道宽度，避免 move 里反复 layout */
let dragTrackWidth = 0
let dragClientX = 0
const dragScheduler = createFrameScheduler()
const previewSeek = createThrottledVideoSeek(() => previewRef.value)

const selectionDuration = computed(() => Math.max(endSec.value - startSec.value, 0))
const rangeLabel = computed(() => formatClipRange(startSec.value, endSec.value))

const startPct = computed(() =>
  duration.value > 0 ? (startSec.value / duration.value) * 100 : 0,
)
const endPct = computed(() =>
  duration.value > 0 ? (endSec.value / duration.value) * 100 : 100,
)
const rangeWidthPct = computed(() => Math.max(endPct.value - startPct.value, 0))
const playheadInRangePct = computed(() => {
  const span = Math.max(endSec.value - startSec.value, 0.001)
  return ((playheadSec.value - startSec.value) / span) * 100
})

const canSubmit = computed(
  () =>
    !!props.videoUrl &&
    duration.value > 0 &&
    selectionDuration.value >= VIDEO_CLIP_MIN_DURATION - 0.001 &&
    !props.submitting &&
    !loadingStrip.value,
)

function applyRange(s: number, e: number) {
  const next = clampClipRange(s, e, duration.value)
  startSec.value = next.start
  endSec.value = next.end
  if (playheadSec.value < next.start || playheadSec.value > next.end) {
    playheadSec.value = next.start
    previewSeek.seek(next.start)
  }
}

function pxToTime(clientX: number) {
  const el = trackRef.value
  if (!el || duration.value <= 0) return 0
  const rect = el.getBoundingClientRect()
  if (!(rect.width > 1)) return 0
  const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1)
  return ratio * duration.value
}

function syncPreviewTime(time: number, immediate = false) {
  if (immediate) {
    previewSeek.seek(time)
    previewSeek.flush()
    return
  }
  previewSeek.seek(time)
}

function pausePreview() {
  const v = previewRef.value
  if (!v) return
  v.pause()
  playing.value = false
}

async function togglePlay() {
  const v = previewRef.value
  if (!v || duration.value <= 0) return
  if (!v.paused) {
    pausePreview()
    return
  }

  previewSeek.cancel()
  let t = playheadSec.value
  if (t < startSec.value || t >= endSec.value - 0.05) {
    t = startSec.value
    playheadSec.value = t
  }

  try {
    await seekVideoElement(v, t)
    await v.play()
    playing.value = true
  } catch {
    playing.value = false
  }
}

function onPreviewTimeUpdate() {
  const v = previewRef.value
  if (!v || dragKind.value) return
  const ct = v.currentTime
  playheadSec.value = ct
  if (playing.value && ct >= endSec.value - 0.04) {
    pausePreview()
    playheadSec.value = startSec.value
    void seekVideoElement(v, startSec.value)
  }
}

function onPreviewMeta() {
  const v = previewRef.value
  if (!v) return
  const d = Number.isFinite(v.duration) ? v.duration : 0
  if (d <= 0) return
  // 预览时长兜底（胶片跨域失败时 duration 可能为 0）
  if (duration.value <= 0 || Math.abs(duration.value - d) > 1) {
    duration.value = d
    if (endSec.value <= startSec.value || endSec.value > d) {
      endSec.value = Math.min(Math.max(d * 0.35, VIDEO_CLIP_MIN_DURATION), d)
      startSec.value = 0
      playheadSec.value = 0
    }
  }
}

function applyDragFromPointer(clientX: number) {
  const kind = dragKind.value
  if (!kind || duration.value <= 0) return
  if (dragTrackWidth <= 1) {
    dragTrackWidth = trackRef.value?.getBoundingClientRect().width ?? 0
  }
  const dTime = trackDeltaTime(clientX, dragOriginX.value, dragTrackWidth, duration.value)
  const min = VIDEO_CLIP_MIN_DURATION
  const dur = duration.value

  if (kind === 'start') {
    const nextStart = Math.min(
      Math.max(dragStartAt.value + dTime, 0),
      dragEndAt.value - min,
    )
    applyRange(nextStart, dragEndAt.value)
    playheadSec.value = nextStart
    previewSeek.seek(nextStart)
  } else if (kind === 'end') {
    const nextEnd = Math.max(
      Math.min(dragEndAt.value + dTime, dur),
      dragStartAt.value + min,
    )
    applyRange(dragStartAt.value, nextEnd)
    playheadSec.value = Math.min(Math.max(playheadSec.value, dragStartAt.value), nextEnd)
    previewSeek.seek(playheadSec.value)
  } else if (kind === 'range') {
    const len = dragEndAt.value - dragStartAt.value
    let s = dragStartAt.value + dTime
    let e = s + len
    if (s < 0) {
      s = 0
      e = len
    }
    if (e > dur) {
      e = dur
      s = e - len
    }
    applyRange(s, e)
    playheadSec.value = s
    previewSeek.seek(s)
  } else if (kind === 'playhead') {
    const t = Math.min(
      Math.max(dragPlayheadAt.value + dTime, startSec.value),
      endSec.value,
    )
    playheadSec.value = t
    previewSeek.seek(t)
  }
}

function onPointerDown(kind: DragKind, ev: PointerEvent) {
  if (!kind || duration.value <= 0 || dragKind.value) return
  ev.preventDefault()
  ev.stopPropagation()
  pausePreview()
  dragKind.value = kind
  dragOriginX.value = ev.clientX
  dragClientX = ev.clientX
  dragStartAt.value = startSec.value
  dragEndAt.value = endSec.value
  dragPlayheadAt.value = playheadSec.value
  dragTrackWidth = trackRef.value?.getBoundingClientRect().width ?? 0
  try {
    ;(ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId)
  } catch {
    /* ignore */
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
}

function onPointerMove(ev: PointerEvent) {
  if (!dragKind.value) return
  dragClientX = ev.clientX
  dragScheduler.schedule(() => applyDragFromPointer(dragClientX))
}

function onPointerUp() {
  if (!dragKind.value) {
    dragScheduler.cancel()
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerUp)
    return
  }
  dragScheduler.flush()
  applyDragFromPointer(dragClientX)
  previewSeek.flush()
  dragKind.value = null
  dragTrackWidth = 0
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
}

function onTrackClick(ev: MouseEvent) {
  if (dragKind.value || duration.value <= 0) return
  if ((ev.target as HTMLElement).closest('.ff-clip-handle, .ff-clip-range, .ff-clip-playhead')) {
    return
  }
  const t = pxToTime(ev.clientX)
  playheadSec.value = Math.min(Math.max(t, startSec.value), endSec.value)
  pausePreview()
  syncPreviewTime(playheadSec.value, true)
}

function onSubmit() {
  if (!canSubmit.value) return
  pausePreview()
  emit('submit', {
    startSec: startSec.value,
    endSec: endSec.value,
    durationSec: selectionDuration.value,
    sourceDurationSec: duration.value,
  })
}

async function loadFilmstrip() {
  if (!props.videoUrl) {
    frames.value = []
    duration.value = 0
    return
  }
  loadingStrip.value = true
  try {
    const result = await buildFilmstripFrames(props.videoUrl)
    frames.value = result.frames
    if (result.duration > 0) {
      duration.value = result.duration
    }
    const d = duration.value
    if (d > 0) {
      const defaultEnd = Math.min(Math.max(d * 0.35, VIDEO_CLIP_MIN_DURATION), d)
      startSec.value = 0
      endSec.value = defaultEnd
      playheadSec.value = 0
      await nextTick()
      syncPreviewTime(0, true)
    }
  } finally {
    loadingStrip.value = false
  }
}

function resetState() {
  pausePreview()
  previewSeek.cancel()
  dragScheduler.cancel()
  frames.value = []
  duration.value = 0
  startSec.value = 0
  endSec.value = 5
  playheadSec.value = 0
  loadingStrip.value = false
  dragKind.value = null
  dragTrackWidth = 0
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      resetState()
      await nextTick()
      await loadFilmstrip()
      if (previewRef.value) previewRef.value.load()
    } else {
      pausePreview()
      onPointerUp()
      previewSeek.cancel()
      dragScheduler.cancel()
    }
  },
)

onBeforeUnmount(() => {
  onPointerUp()
  previewSeek.cancel()
  dragScheduler.cancel()
  pausePreview()
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-clip-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="ff-clip-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.videoClip.title')"
        @click.stop
      >
        <header class="ff-clip-head">
          <div>
            <h3>{{ t('canvas.videoClip.title') }}</h3>
            <p>{{ t('canvas.videoClip.subtitle') }}</p>
          </div>
        </header>

        <div class="ff-clip-preview">
          <video
            ref="previewRef"
            class="ff-clip-video"
            :src="videoUrl"
            :poster="poster || undefined"
            playsinline
            preload="auto"
            @loadedmetadata="onPreviewMeta"
            @timeupdate="onPreviewTimeUpdate"
            @ended="playing = false"
            @play="playing = true"
            @pause="playing = false"
            @click="togglePlay"
          />
          <button
            type="button"
            class="ff-clip-play"
            :title="playing ? t('canvas.videoClip.pause') : t('canvas.videoClip.play')"
            @click.stop="togglePlay"
          >
            <NavIcon :name="playing ? 'pause' : 'play'" />
          </button>
        </div>

        <div class="ff-clip-timeline">
          <div class="ff-clip-time-row">
            <span :title="t('canvas.videoClip.startHandle')">{{ formatClipClock(startSec, true) }}</span>
            <span class="ff-clip-time-mid" :title="t('canvas.videoClip.playhead')">
              {{ formatClipClock(playheadSec, true) }}
            </span>
            <span :title="t('canvas.videoClip.endHandle')">{{ formatClipClock(endSec, true) }}</span>
          </div>
          <div class="ff-clip-range-meta">
            <span class="ff-clip-range-label">{{ rangeLabel }}</span>
            <span class="ff-clip-range-len">{{ formatClipDuration(selectionDuration) }}</span>
          </div>

          <div
            ref="trackRef"
            class="ff-clip-track"
            :class="{ loading: loadingStrip }"
            @click="onTrackClick"
          >
            <div class="ff-clip-film">
              <div
                v-for="(src, i) in frames"
                :key="i"
                class="ff-clip-frame"
                :style="src ? { backgroundImage: `url(${src})` } : undefined"
              />
              <div v-if="!frames.length && loadingStrip" class="ff-clip-loading">
                {{ t('canvas.videoClip.loadingStrip') }}
              </div>
              <div v-else-if="!frames.length" class="ff-clip-loading">
                {{ t('canvas.videoClip.stripFallback') }}
              </div>
            </div>

            <!-- 未选区遮罩 -->
            <div class="ff-clip-shade left" :style="{ width: `${startPct}%` }" />
            <div class="ff-clip-shade right" :style="{ width: `${100 - endPct}%` }" />

            <!-- 选区 -->
            <div
              class="ff-clip-range"
              :style="{ left: `${startPct}%`, width: `${rangeWidthPct}%` }"
              @pointerdown="onPointerDown('range', $event)"
            >
              <span class="ff-clip-duration-badge">{{ formatClipDuration(selectionDuration) }}</span>

              <button
                type="button"
                class="ff-clip-handle left"
                :aria-label="t('canvas.videoClip.startHandle')"
                @pointerdown.stop="onPointerDown('start', $event)"
              />
              <button
                type="button"
                class="ff-clip-handle right"
                :aria-label="t('canvas.videoClip.endHandle')"
                @pointerdown.stop="onPointerDown('end', $event)"
              />

              <div
                class="ff-clip-playhead"
                :style="{ left: `${playheadInRangePct}%` }"
                @pointerdown.stop="onPointerDown('playhead', $event)"
              >
                <span class="ff-clip-playhead-tip">{{ formatClipClock(playheadSec, true) }}</span>
              </div>
            </div>
          </div>

          <p class="ff-clip-hint">{{ t('canvas.videoClip.hint') }}</p>
        </div>

        <footer class="ff-clip-foot">
          <button type="button" class="ff-clip-cancel" @click="emit('close')">
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="ff-clip-submit"
            :disabled="!canSubmit"
            :title="t('canvas.videoClip.submit')"
            @click="onSubmit"
          >
            <NavIcon name="sendUp" />
            <span>{{ t('canvas.videoClip.submit') }}</span>
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-clip-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(15, 18, 26, 0.42);
  backdrop-filter: blur(6px);
}
.ff-clip-dialog {
  width: min(420px, calc(100vw - 32px));
  max-height: min(88vh, 580px);
  overflow: auto;
  padding: 14px 14px 12px;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 22%, #e4e4e7);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.18);
}
:root[data-theme='dark'] .ff-clip-dialog {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 36%, #4b5568);
  background: rgba(30, 35, 48, 0.98);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.42);
}
.ff-clip-head {
  margin-bottom: 10px;
}
.ff-clip-head h3 {
  margin: 0;
  color: #18181b;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.3;
}
.ff-clip-head p {
  margin: 4px 0 0;
  color: #71717a;
  font-size: 12px;
  line-height: 1.4;
}
:root[data-theme='dark'] .ff-clip-head h3 {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-clip-head p {
  color: #a1a1aa;
}

.ff-clip-preview {
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  background: #111318;
  height: 148px;
  margin-bottom: 10px;
}
.ff-clip-video {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  background: #000;
  cursor: pointer;
}
.ff-clip-play {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 999px;
  display: grid;
  place-items: center;
  padding: 0 0 0 1px;
  cursor: pointer;
  color: #fff;
  background: rgba(15, 18, 26, 0.72);
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(8px);
}
.ff-clip-play:hover {
  background: rgba(15, 18, 26, 0.9);
}
.ff-clip-play :deep(.icon) {
  width: 13px;
  height: 13px;
  display: inline-flex;
}
.ff-clip-play :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: currentColor;
  stroke: none;
}

.ff-clip-timeline {
  margin-bottom: 12px;
}
.ff-clip-time-row {
  display: flex;
  justify-content: space-between;
  margin-bottom: 6px;
  color: #71717a;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.ff-clip-time-mid {
  color: var(--nav-active-solid, #7c3aed);
  font-weight: 600;
}
:root[data-theme='dark'] .ff-clip-time-row {
  color: #a1a1aa;
}
.ff-clip-range-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 8px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.ff-clip-range-label {
  font-weight: 600;
  color: #3f3f46;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.ff-clip-range-len {
  font-weight: 600;
  color: var(--nav-active-solid, #7c3aed);
}
:root[data-theme='dark'] .ff-clip-range-label {
  color: #e4e4e7;
}

.ff-clip-track {
  position: relative;
  height: 48px;
  margin-bottom: 2px;
  border-radius: 10px;
  user-select: none;
  touch-action: none;
  cursor: pointer;
  overflow: visible;
  contain: layout style;
}
.ff-clip-track.loading {
  opacity: 0.92;
}
.ff-clip-film {
  position: absolute;
  inset: 0;
  display: flex;
  border-radius: 10px;
  overflow: hidden;
  background: #18181b;
}
.ff-clip-frame {
  flex: 1 0 0;
  min-width: 0;
  height: 100%;
  background-color: #27272a;
  background-size: cover;
  background-position: center;
  border-right: 1px solid rgba(255, 255, 255, 0.55);
}
.ff-clip-frame:last-child {
  border-right: none;
}
.ff-clip-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #a1a1aa;
  font-size: 12px;
  background: #1f2937;
  z-index: 1;
}

.ff-clip-shade {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 2;
  background: rgba(0, 0, 0, 0.48);
  pointer-events: none;
}
.ff-clip-shade.left {
  left: 0;
}
.ff-clip-shade.right {
  right: 0;
}

.ff-clip-range {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 3;
  box-sizing: border-box;
  border: 2px solid #fff;
  border-radius: 8px;
  cursor: grab;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.2);
}
.ff-clip-range:active {
  cursor: grabbing;
}
.ff-clip-duration-badge {
  position: absolute;
  left: 50%;
  bottom: -18px;
  transform: translateX(-50%);
  padding: 0 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.95);
  color: #27272a;
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.12);
  pointer-events: none;
}
:root[data-theme='dark'] .ff-clip-duration-badge {
  background: #e4e4e7;
  color: #18181b;
}

.ff-clip-handle {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 8px;
  height: 30px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: #18181b;
  box-shadow: 0 0 0 2px #fff;
  cursor: ew-resize;
  z-index: 4;
}
.ff-clip-handle.left {
  left: -4px;
}
.ff-clip-handle.right {
  right: -4px;
}
.ff-clip-handle:hover {
  background: #000;
}

.ff-clip-playhead {
  position: absolute;
  top: -3px;
  bottom: -3px;
  width: 2px;
  margin-left: -1px;
  background: #fff;
  z-index: 5;
  cursor: ew-resize;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15);
  will-change: left;
}
.ff-clip-playhead-tip {
  position: absolute;
  top: -22px;
  left: 50%;
  transform: translateX(-50%);
  padding: 1px 6px;
  border-radius: 6px;
  background: #fff;
  color: #18181b;
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  box-shadow: 0 3px 10px rgba(15, 23, 42, 0.15);
  pointer-events: none;
}
:root[data-theme='dark'] .ff-clip-playhead-tip {
  background: #f4f4f5;
}

.ff-clip-hint {
  margin: 22px 0 0;
  color: #a1a1aa;
  font-size: 11px;
  line-height: 1.35;
}

.ff-clip-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}
.ff-clip-cancel {
  height: 34px;
  padding: 0 12px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #71717a;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.ff-clip-cancel:hover {
  background: #f4f4f5;
  color: #3f3f46;
}
:root[data-theme='dark'] .ff-clip-cancel {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-clip-cancel:hover {
  background: #2a3140;
  color: #e4e4e7;
}
.ff-clip-submit {
  height: 34px;
  padding: 0 14px;
  border: none;
  border-radius: 999px;
  background: var(--ff-action-bg);
  color: #fff;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 6px 16px var(--ff-action-shadow);
  transition:
    transform 0.15s ease,
    filter 0.15s ease,
    opacity 0.15s ease;
}
.ff-clip-submit:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}
.ff-clip-submit:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  transform: none;
}
.ff-clip-submit :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
  color: #fff;
}
.ff-clip-submit :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #fff;
  stroke-width: 2.1;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
