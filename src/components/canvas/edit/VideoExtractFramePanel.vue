<script setup lang="ts">
/**
 * 视频节点 · 抽帧弹窗
 * 顶部播放器用于 scrub 选取「当前帧」
 */
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import type { ExtractFrameMode } from '@/canvas/extractFrame'
import { createThrottledVideoSeek } from '@/canvas/videoClip'

export type ExtractFrameSubmitPayload = {
  mode: ExtractFrameMode
  /** 播放器当前时间（秒），截当前帧使用 */
  currentTime: number
}

const props = defineProps<{
  open: boolean
  videoUrl: string
  poster?: string
  submitting?: boolean
}>()

const emit = defineEmits<{
  close: []
  submit: [payload: ExtractFrameSubmitPayload]
}>()

const { t } = useI18n()

const mode = ref<ExtractFrameMode>('first')
const modes: ExtractFrameMode[] = ['first', 'last', 'current']

const videoRef = ref<HTMLVideoElement | null>(null)
const playing = ref(false)
const duration = ref(0)
const currentTime = ref(0)
const seeking = ref(false)
const previewSeek = createThrottledVideoSeek(() => videoRef.value, {
  minIntervalMs: 80,
  minDeltaSec: 0.03,
})

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function pausePreview() {
  const v = videoRef.value
  if (!v) return
  v.pause()
  playing.value = false
}

function seekPreview(time: number, immediate = true) {
  const d = duration.value
  const t = Math.min(Math.max(time, 0), Math.max(d > 0 ? d - 0.01 : time, 0))
  if (!Number.isFinite(t)) return
  currentTime.value = t
  pausePreview()
  if (immediate) {
    previewSeek.seek(t)
    previewSeek.flush()
  } else {
    previewSeek.seek(t)
  }
}

function setMode(id: ExtractFrameMode) {
  mode.value = id
  const d = duration.value
  if (id === 'first') seekPreview(0.04)
  else if (id === 'last' && d > 0) seekPreview(Math.max(d - 0.08, 0.04))
  /* current: 保持当前位置 */
}

async function togglePlay() {
  const v = videoRef.value
  if (!v) return
  if (v.paused) {
    try {
      await v.play()
      playing.value = true
      mode.value = 'current'
    } catch {
      playing.value = false
    }
  } else {
    pausePreview()
  }
}

function onTimeUpdate() {
  if (seeking.value) return
  const v = videoRef.value
  if (!v) return
  currentTime.value = v.currentTime || 0
}

function onLoadedMeta() {
  const v = videoRef.value
  if (!v) return
  duration.value = Number.isFinite(v.duration) ? v.duration : 0
  if (mode.value === 'first') seekPreview(0.04)
}

function onEnded() {
  playing.value = false
}

function onSeekInput(ev: Event) {
  const raw = Number((ev.target as HTMLInputElement).value)
  if (!Number.isFinite(raw)) return
  seeking.value = true
  mode.value = 'current'
  currentTime.value = raw
  pausePreview()
  previewSeek.seek(raw)
}

function onSeekChange() {
  seeking.value = false
  mode.value = 'current'
  previewSeek.flush()
}

function onSubmit() {
  if (props.submitting || !props.videoUrl) return
  pausePreview()
  previewSeek.flush()
  const v = videoRef.value
  const time = v?.currentTime ?? currentTime.value
  emit('submit', {
    mode: mode.value,
    currentTime: Number.isFinite(time) ? time : 0,
  })
}

function resetPlayer() {
  pausePreview()
  previewSeek.cancel()
  mode.value = 'first'
  currentTime.value = 0
  duration.value = 0
  seeking.value = false
  const v = videoRef.value
  if (v) {
    try {
      v.pause()
      v.currentTime = 0.04
    } catch {
      /* ignore */
    }
  }
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      resetPlayer()
      await nextTick()
      const v = videoRef.value
      if (v) {
        v.load()
      }
    } else {
      pausePreview()
      previewSeek.cancel()
    }
  },
)

onBeforeUnmount(() => {
  previewSeek.cancel()
  pausePreview()
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-extract-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="ff-extract-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.extractFrame.title')"
        @click.stop
      >
        <header class="ff-extract-head">
          <div>
            <h3>{{ t('canvas.extractFrame.title') }}</h3>
            <p>{{ t('canvas.extractFrame.subtitle') }}</p>
          </div>
        </header>

        <div class="ff-extract-player">
          <div class="ff-extract-stage">
            <video
              ref="videoRef"
              class="ff-extract-video"
              :src="videoUrl"
              :poster="poster || undefined"
              playsinline
              preload="auto"
              @loadedmetadata="onLoadedMeta"
              @timeupdate="onTimeUpdate"
              @ended="onEnded"
              @play="playing = true"
              @pause="playing = false"
              @click="togglePlay"
            />
            <button
              type="button"
              class="ff-extract-play"
              :title="playing ? t('canvas.extractFrame.pause') : t('canvas.extractFrame.play')"
              :aria-label="playing ? t('canvas.extractFrame.pause') : t('canvas.extractFrame.play')"
              @click.stop="togglePlay"
            >
              <NavIcon :name="playing ? 'pause' : 'play'" />
            </button>
          </div>

          <div class="ff-extract-timeline">
            <span class="ff-extract-time">{{ formatTime(currentTime) }}</span>
            <input
              class="ff-extract-seek"
              type="range"
              min="0"
              :max="duration || 0"
              step="0.04"
              :value="currentTime"
              :aria-label="t('canvas.extractFrame.scrub')"
              :disabled="!duration"
              @input="onSeekInput"
              @change="onSeekChange"
            />
            <span class="ff-extract-time">{{ formatTime(duration) }}</span>
          </div>
          <p class="ff-extract-hint">{{ t('canvas.extractFrame.playerHint') }}</p>
        </div>

        <div class="ff-extract-body">
          <div class="ff-extract-label">{{ t('canvas.extractFrame.frameSelect') }}</div>
          <div class="ff-extract-modes" role="radiogroup" :aria-label="t('canvas.extractFrame.frameSelect')">
            <button
              v-for="id in modes"
              :key="id"
              type="button"
              class="ff-extract-mode"
              :class="{ active: mode === id }"
              role="radio"
              :aria-checked="mode === id"
              @click="setMode(id)"
            >
              {{ t(`canvas.extractFrame.modes.${id}`) }}
            </button>
          </div>
        </div>

        <footer class="ff-extract-foot">
          <button type="button" class="ff-extract-cancel" @click="emit('close')">
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="ff-extract-submit"
            :disabled="submitting || !videoUrl"
            :title="t('canvas.extractFrame.submit')"
            @click="onSubmit"
          >
            <NavIcon name="sendUp" />
            <span>{{ t('canvas.extractFrame.submit') }}</span>
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-extract-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 18, 26, 0.42);
  backdrop-filter: blur(6px);
}
.ff-extract-dialog {
  width: min(520px, calc(100vw - 32px));
  max-height: min(92vh, 860px);
  overflow: auto;
  padding: 22px 20px 16px;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 22%, #e4e4e7);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 22px 56px rgba(15, 23, 42, 0.2);
}
:root[data-theme='dark'] .ff-extract-dialog {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 36%, #4b5568);
  background: rgba(30, 35, 48, 0.98);
  box-shadow: 0 22px 56px rgba(0, 0, 0, 0.45);
}
.ff-extract-head {
  margin-bottom: 14px;
}
.ff-extract-head h3 {
  margin: 0;
  color: #18181b;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}
.ff-extract-head p {
  margin: 8px 0 0;
  color: #71717a;
  font-size: 13px;
  line-height: 1.5;
}
:root[data-theme='dark'] .ff-extract-head h3 {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-extract-head p {
  color: #a1a1aa;
}

.ff-extract-player {
  margin-bottom: 18px;
}
.ff-extract-stage {
  position: relative;
  border-radius: 14px;
  overflow: hidden;
  background: #111318;
  aspect-ratio: 16 / 9;
}
.ff-extract-video {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  background: #000;
  cursor: pointer;
}
.ff-extract-play {
  position: absolute;
  right: 12px;
  bottom: 12px;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 999px;
  display: grid;
  place-items: center;
  padding: 0 0 0 1px;
  cursor: pointer;
  color: #fff;
  background: rgba(15, 18, 26, 0.72);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(8px);
  transition: transform 0.15s ease, background 0.15s ease;
}
.ff-extract-play:hover {
  background: rgba(15, 18, 26, 0.9);
  transform: scale(1.05);
}
.ff-extract-play :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-extract-play :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: currentColor;
  stroke: none;
}
/* 暂停图标用描边更清晰 */
.ff-extract-play :deep(.icon svg path:only-child) {
  /* play triangle filled via fill */
}

.ff-extract-timeline {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}
.ff-extract-time {
  flex-shrink: 0;
  min-width: 36px;
  color: #71717a;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
:root[data-theme='dark'] .ff-extract-time {
  color: #a1a1aa;
}
.ff-extract-seek {
  flex: 1;
  min-width: 0;
  height: 6px;
  appearance: none;
  border-radius: 999px;
  background: #e4e4e7;
  cursor: pointer;
}
:root[data-theme='dark'] .ff-extract-seek {
  background: #3f4654;
}
.ff-extract-seek::-webkit-slider-thumb {
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--nav-active-solid, #8b5cf6);
  border: 2px solid #fff;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.25);
  cursor: pointer;
}
.ff-extract-seek::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--nav-active-solid, #8b5cf6);
  border: 2px solid #fff;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.25);
  cursor: pointer;
}
.ff-extract-seek:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.ff-extract-hint {
  margin: 8px 0 0;
  color: #a1a1aa;
  font-size: 12px;
  line-height: 1.4;
}

.ff-extract-body {
  margin-bottom: 20px;
}
.ff-extract-label {
  margin-bottom: 10px;
  color: #71717a;
  font-size: 13px;
  font-weight: 500;
}
:root[data-theme='dark'] .ff-extract-label {
  color: #a1a1aa;
}
.ff-extract-modes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.ff-extract-mode {
  flex: 1 1 auto;
  min-width: 0;
  height: 40px;
  padding: 0 12px;
  border: 1px solid #e4e4e7;
  border-radius: 12px;
  background: #fff;
  color: #52525b;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.ff-extract-mode:hover:not(.active) {
  background: #f4f4f5;
  border-color: #d4d4d8;
}
.ff-extract-mode.active {
  border-color: color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 55%, #e4e4e7);
  background: color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 12%, #fff);
  color: var(--nav-active-solid, #7c3aed);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 18%, transparent);
}
:root[data-theme='dark'] .ff-extract-mode {
  border-color: #3f4654;
  background: #1a1f2b;
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-extract-mode:hover:not(.active) {
  background: #2a3140;
  border-color: #4b5568;
}
:root[data-theme='dark'] .ff-extract-mode.active {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 50%, #4b5568);
  background: color-mix(in srgb, var(--nav-active-solid, #818cf8) 18%, #1e2330);
  color: #c4b5fd;
}
.ff-extract-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}
.ff-extract-cancel {
  height: 40px;
  padding: 0 14px;
  border: none;
  border-radius: 12px;
  background: transparent;
  color: #71717a;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.ff-extract-cancel:hover {
  background: #f4f4f5;
  color: #3f3f46;
}
:root[data-theme='dark'] .ff-extract-cancel {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-extract-cancel:hover {
  background: #2a3140;
  color: #e4e4e7;
}
.ff-extract-submit {
  height: 40px;
  padding: 0 16px;
  border: none;
  border-radius: 999px;
  background: var(--ff-action-bg);
  color: #fff;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 8px 20px var(--ff-action-shadow);
  transition: transform 0.15s ease, filter 0.15s ease, opacity 0.15s ease;
}
.ff-extract-submit:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}
.ff-extract-submit:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  transform: none;
}
.ff-extract-submit :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
  color: #fff;
}
.ff-extract-submit :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #fff;
  stroke-width: 2.1;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
