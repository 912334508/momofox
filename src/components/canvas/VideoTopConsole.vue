<script setup lang="ts">
/**
 * 视频节点 · 顶部操作栏
 */
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import VideoExtractFramePanel from '@/components/canvas/edit/VideoExtractFramePanel.vue'
import VideoHdPanel from '@/components/canvas/edit/VideoHdPanel.vue'
import VideoClipPanel from '@/components/canvas/edit/VideoClipPanel.vue'
import VideoAudioSplitPanel from '@/components/canvas/edit/VideoAudioSplitPanel.vue'
import VideoAnalyzePanel from '@/components/canvas/edit/VideoAnalyzePanel.vue'
import VideoReshootPanel from '@/components/canvas/edit/VideoReshootPanel.vue'
import type { VideoReshootSubmitPayload } from '@/components/canvas/edit/VideoReshootPanel.vue'
import { CANVAS_FLOAT_GAP } from '@/canvas/floatLayout'
import { useNodeFloatAnchor } from '@/canvas/useNodeFloatAnchor'
import {
  SHOW_VIDEO_MORE_MENU,
  VIDEO_MORE_ITEMS,
  VIDEO_TOOL_MASKS,
  VIDEO_TOOLBAR_ITEMS,
  VIDEO_UTIL_ITEMS,
  videoToolNeedsMedia,
  videoUtilNeedsMedia,
} from '@/canvas/videoTools'
import {
  captureVideoFrameSafe,
  type ExtractFrameMode,
} from '@/canvas/extractFrame'
import type { VideoHdSubmitPayload } from '@/canvas/videoHd'
import type { VideoClipSubmitPayload } from '@/canvas/videoClip'
import { formatClipClock, formatClipDuration } from '@/canvas/videoClip'
import { randomCanvasTestVideo } from '@/data/mock/canvas-test-videos'
import { MOCK_VIDEO_ANALYZE_PROMPT } from '@/data/mock/video-analyze-prompt'
import { videoConfigFromData } from '@/canvas/workflow'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import type { CanvasFlowNode } from '@/types/canvas'

const props = defineProps<{
  node: CanvasFlowNode
}>()

const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()

const moreOpen = ref(false)
const moreRoot = ref<HTMLElement | null>(null)
const fullscreen = ref(false)
const extractOpen = ref(false)
const extractSubmitting = ref(false)
const hdOpen = ref(false)
const hdSubmitting = ref(false)
const clipOpen = ref(false)
const clipSubmitting = ref(false)
const audioSplitOpen = ref(false)
const audioSplitSubmitting = ref(false)
const analyzeOpen = ref(false)
const analyzeSubmitting = ref(false)
const reshootOpen = ref(false)
const reshootSubmitting = ref(false)

/** 研发阶段测试音频（分离成功 mock） */
const MOCK_SPLIT_AUDIO_URL =
  'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3'

const config = computed(() => videoConfigFromData(props.node.data))
const mediaUrl = computed(() => config.value.mediaUrl || '')
const hasMedia = computed(() => !!mediaUrl.value)
const nodeId = computed(() => props.node.id)

const toolItems = VIDEO_TOOLBAR_ITEMS
const moreMenuItems = VIDEO_MORE_ITEMS
const showMoreMenu = SHOW_VIDEO_MORE_MENU
const utilItems = VIDEO_UTIL_ITEMS

const { anchor } = useNodeFloatAnchor({
  nodeId,
  enabled: computed(() => true),
  side: 'above',
  hideWhenMasks: [...VIDEO_TOOL_MASKS],
  extraDeps: hasMedia,
})

function onSoon() {
  window.alert(t('canvas.videoConsole.comingSoon'))
}

function onDownload() {
  const url = mediaUrl.value
  if (!url) return
  const a = document.createElement('a')
  a.href = url
  a.download = `${config.value.title || 'video'}.mp4`
  a.target = '_blank'
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

function openFullscreen() {
  if (!hasMedia.value) return
  fullscreen.value = true
  document.body.style.overflow = 'hidden'
}

function closeFullscreen() {
  fullscreen.value = false
  document.body.style.removeProperty('overflow')
}

function onTool(id: string) {
  if (videoToolNeedsMedia(id) && !hasMedia.value) return
  if (id === 'extractFrame') {
    extractOpen.value = true
    return
  }
  if (id === 'hd') {
    hdOpen.value = true
    return
  }
  if (id === 'clip') {
    clipOpen.value = true
    return
  }
  if (id === 'audioSplit') {
    audioSplitOpen.value = true
    return
  }
  if (id === 'analyze') {
    analyzeOpen.value = true
    return
  }
  if (id === 'reshoot') {
    reshootOpen.value = true
    return
  }
  onSoon()
}

function onMoreMenu(id: string) {
  moreOpen.value = false
  if (videoToolNeedsMedia(id) && !hasMedia.value) return
  onSoon()
}

function onUtil(id: string) {
  if (id === 'download') {
    onDownload()
    return
  }
  if (id === 'expand') {
    openFullscreen()
    return
  }
  onSoon()
}

async function onExtractSubmit(payload: { mode: ExtractFrameMode; currentTime: number }) {
  const url = mediaUrl.value
  if (!url || extractSubmitting.value) return
  extractSubmitting.value = true
  try {
    const { mode, currentTime } = payload
    const modeLabel = t(`canvas.extractFrame.modes.${mode}`)
    const frameUrl = await captureVideoFrameSafe(url, mode, modeLabel, currentTime)
    const title = `${config.value.title || t('canvas.kind.video')} · ${modeLabel}`
    bridge?.addPortNode?.(nodeId.value, 'out', 'image', undefined, {
      title,
      mediaUrl: frameUrl,
      thumbUrl: frameUrl,
      ratio: config.value.ratio || '16:9',
      status: 'ready',
      sourceAction: 'extractFrame',
      prompt: t('canvas.extractFrame.promptFrom', { mode: modeLabel }),
    })
    extractOpen.value = false
  } finally {
    extractSubmitting.value = false
  }
}

function onHdSubmit(payload: VideoHdSubmitPayload) {
  if (!hasMedia.value || hdSubmitting.value) return
  hdSubmitting.value = true
  try {
    const sample = randomCanvasTestVideo(mediaUrl.value)
    const versionLabel = t(`canvas.videoHd.versions.${payload.version}`)
    const resLabel = t(`canvas.videoHd.resolutions.${payload.resolution}`)
    const title = `${config.value.title || t('canvas.kind.video')} · ${resLabel}`
    bridge?.addPortNode?.(nodeId.value, 'out', 'video', undefined, {
      title,
      mediaUrl: sample.url,
      thumbUrl: sample.poster || config.value.thumbUrl,
      ratio: config.value.ratio || '16:9',
      duration: sample.durationSec ?? config.value.duration,
      resolution: payload.resolution,
      status: 'ready',
      sourceAction: 'videoHd',
      prompt: t('canvas.videoHd.promptFrom', {
        version: versionLabel,
        resolution: resLabel,
      }),
    })
    hdOpen.value = false
  } finally {
    hdSubmitting.value = false
  }
}

/**
 * 截取：目前 mock 下游视频节点；payload.start/end 预留给服务端剪辑 API。
 */
function onClipSubmit(payload: VideoClipSubmitPayload) {
  if (!hasMedia.value || clipSubmitting.value) return
  clipSubmitting.value = true
  try {
    const sample = randomCanvasTestVideo(mediaUrl.value)
    const rangeLabel = `${formatClipClock(payload.startSec)}–${formatClipClock(payload.endSec)}`
    console.log('[canvas video clip]', {
      sourceUrl: mediaUrl.value,
      startSec: payload.startSec,
      endSec: payload.endSec,
      durationSec: payload.durationSec,
      sourceDurationSec: payload.sourceDurationSec,
    })
    bridge?.addPortNode?.(nodeId.value, 'out', 'video', undefined, {
      title: `${config.value.title || t('canvas.kind.video')} · ${formatClipDuration(payload.durationSec)}`,
      mediaUrl: sample.url,
      thumbUrl: sample.poster || config.value.thumbUrl,
      ratio: config.value.ratio || '16:9',
      duration: payload.durationSec,
      clipStart: payload.startSec,
      clipEnd: payload.endSec,
      status: 'ready',
      sourceAction: 'videoClip',
      prompt: t('canvas.videoClip.promptFrom', {
        range: rangeLabel,
        duration: formatClipDuration(payload.durationSec),
      }),
    })
    clipOpen.value = false
  } finally {
    clipSubmitting.value = false
  }
}

/** 音频分离：mock 音频 URL，下游新增 audio 节点 */
function onAudioSplitSubmit() {
  if (!hasMedia.value || audioSplitSubmitting.value) return
  audioSplitSubmitting.value = true
  try {
    const base = config.value.title || t('canvas.kind.video')
    bridge?.addPortNode?.(nodeId.value, 'out', 'audio', undefined, {
      title: t('canvas.audioSplit.resultTitle', { name: base }),
      mediaUrl: MOCK_SPLIT_AUDIO_URL,
      status: 'ready',
      sourceAction: 'audioSplit',
      prompt: t('canvas.audioSplit.promptFrom', { name: base }),
    })
    audioSplitOpen.value = false
  } finally {
    audioSplitSubmitting.value = false
  }
}

/** 视频解析：mock 创作文案 → 文本节点 */
function onAnalyzeSubmit() {
  if (!hasMedia.value || analyzeSubmitting.value) return
  analyzeSubmitting.value = true
  try {
    const text = MOCK_VIDEO_ANALYZE_PROMPT
    bridge?.addPortNode?.(nodeId.value, 'out', 'text', undefined, {
      title: t('canvas.videoAnalyze.resultTitle'),
      bodyText: text,
      prompt: text,
      status: 'ready',
      sourceAction: 'videoAnalyze',
    })
    analyzeOpen.value = false
  } finally {
    analyzeSubmitting.value = false
  }
}

/** 片段重拍：mock 下游视频；区间与提示词预留给服务端 */
function onReshootSubmit(payload: VideoReshootSubmitPayload) {
  if (!hasMedia.value || reshootSubmitting.value) return
  reshootSubmitting.value = true
  try {
    const sample = randomCanvasTestVideo(mediaUrl.value)
    const rangeLabel = `${formatClipClock(payload.startSec)}–${formatClipClock(payload.endSec)}`
    console.log('[canvas video reshoot]', {
      sourceUrl: mediaUrl.value,
      ...payload,
    })
    bridge?.addPortNode?.(nodeId.value, 'out', 'video', undefined, {
      title: `${config.value.title || t('canvas.kind.video')} · ${t('canvas.sourceAction.videoReshoot')}`,
      mediaUrl: sample.url,
      thumbUrl: sample.poster || config.value.thumbUrl,
      ratio: config.value.ratio || '16:9',
      duration: payload.durationSec,
      resolution: payload.resolution,
      model: payload.model,
      styleLabel: payload.styleLabel || config.value.styleLabel,
      clipStart: payload.startSec,
      clipEnd: payload.endSec,
      prompt: payload.prompt || t('canvas.videoReshoot.promptFrom', { range: rangeLabel }),
      status: 'ready',
      sourceAction: 'videoReshoot',
    })
    reshootOpen.value = false
  } finally {
    reshootSubmitting.value = false
  }
}

function onDocPointerDown(ev: PointerEvent) {
  const el = moreRoot.value
  if (!el || !moreOpen.value) return
  if (!el.contains(ev.target as Node)) moreOpen.value = false
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  document.body.style.removeProperty('overflow')
})
</script>

<template>
  <Teleport to="body">
    <div
      v-show="anchor.visible"
      class="ff-video-console nodrag nopan nowheel"
      :style="{
        top: `${anchor.top}px`,
        left: `${anchor.left}px`,
        transform: `translate(-50%, calc(-100% - ${CANVAS_FLOAT_GAP}px))`,
      }"
      @wheel.stop
      @mousedown.stop
    >
      <div class="ff-console-tools">
        <button
          v-for="item in toolItems"
          :key="item.id"
          type="button"
          class="ff-console-tool"
          :title="t(`canvas.videoConsole.tools.${item.id}`)"
          :disabled="videoToolNeedsMedia(item.id) && !hasMedia"
          @click="onTool(item.id)"
        >
          <span class="ff-tool-icon-wrap">
            <NavIcon :name="item.icon" />
            <i v-if="'badge' in item && item.badge" class="ff-diamond" aria-hidden="true" />
          </span>
          <span class="ff-tool-label">{{ t(`canvas.videoConsole.tools.${item.id}`) }}</span>
        </button>

        <div v-if="showMoreMenu" ref="moreRoot" class="ff-more">
          <button
            type="button"
            class="ff-console-icon-btn"
            :title="t('canvas.videoConsole.tools.more')"
            :aria-expanded="moreOpen"
            @click="moreOpen = !moreOpen"
          >
            <NavIcon name="more" />
          </button>
          <div v-if="moreOpen" class="ff-more-menu" role="menu">
            <button
              v-for="item in moreMenuItems"
              :key="item.id"
              type="button"
              role="menuitem"
              :disabled="videoToolNeedsMedia(item.id) && !hasMedia"
              @click="onMoreMenu(item.id)"
            >
              <span class="ff-menu-icon-wrap">
                <NavIcon :name="item.icon" />
                <i v-if="'badge' in item && item.badge" class="ff-diamond" aria-hidden="true" />
              </span>
              {{ t(`canvas.videoConsole.menu.${item.id}`) }}
            </button>
          </div>
        </div>
      </div>

      <div class="ff-console-divider" />

      <div class="ff-console-utils">
        <button
          v-for="item in utilItems"
          :key="item.id"
          type="button"
          class="ff-console-icon-btn"
          :title="t(`canvas.videoConsole.utils.${item.id}`)"
          :disabled="videoUtilNeedsMedia(item.id) && !hasMedia"
          @click="onUtil(item.id)"
        >
          <NavIcon :name="item.icon" />
        </button>
      </div>
    </div>

    <div
      v-if="fullscreen && hasMedia"
      class="ff-video-fs-mask"
      role="presentation"
      @click.self="closeFullscreen"
    >
      <button
        type="button"
        class="ff-video-fs-close"
        :title="t('common.close')"
        @click="closeFullscreen"
      >
        <NavIcon name="close" />
      </button>
      <video
        class="ff-video-fs-player"
        :src="mediaUrl"
        :poster="config.thumbUrl || undefined"
        controls
        autoplay
        playsinline
      />
    </div>
  </Teleport>

  <VideoExtractFramePanel
    :open="extractOpen"
    :video-url="mediaUrl"
    :poster="config.thumbUrl || undefined"
    :submitting="extractSubmitting"
    @close="extractOpen = false"
    @submit="onExtractSubmit"
  />

  <VideoHdPanel
    :open="hdOpen"
    :submitting="hdSubmitting"
    @close="hdOpen = false"
    @submit="onHdSubmit"
  />

  <VideoClipPanel
    :open="clipOpen"
    :video-url="mediaUrl"
    :poster="config.thumbUrl || undefined"
    :submitting="clipSubmitting"
    @close="clipOpen = false"
    @submit="onClipSubmit"
  />

  <VideoAudioSplitPanel
    :open="audioSplitOpen"
    :submitting="audioSplitSubmitting"
    @close="audioSplitOpen = false"
    @submit="onAudioSplitSubmit"
  />

  <VideoAnalyzePanel
    :open="analyzeOpen"
    :submitting="analyzeSubmitting"
    @close="analyzeOpen = false"
    @submit="onAnalyzeSubmit"
  />

  <VideoReshootPanel
    :open="reshootOpen"
    :video-url="mediaUrl"
    :poster="config.thumbUrl || undefined"
    :initial-prompt="config.prompt"
    :initial-model="config.model"
    :initial-resolution="config.resolution"
    :initial-style="config.styleLabel"
    :submitting="reshootSubmitting"
    @close="reshootOpen = false"
    @submit="onReshootSubmit"
  />
</template>

<style scoped>
.ff-video-console {
  position: fixed;
  z-index: 1100;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  width: max-content;
  max-width: min(1080px, calc(100vw - 16px));
  padding: 8px 10px;
  border-radius: 16px;
  border: 1px solid #e8e8ec;
  background: #ffffff;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.1);
  pointer-events: auto;
}
:root[data-theme='dark'] .ff-video-console {
  border: 1.5px solid #4b5568;
  background: #1e2330;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
}
.ff-console-tools,
.ff-console-utils {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
}
.ff-console-divider {
  width: 1px;
  height: 24px;
  background: #e8e8ec;
  flex-shrink: 0;
}
:root[data-theme='dark'] .ff-console-divider {
  background: #3f4654;
}
.ff-console-tool {
  position: relative;
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: auto;
  height: 36px;
  padding: 0 8px;
  border: none;
  border-radius: 12px;
  background: transparent;
  color: #3f3f46;
  cursor: pointer;
}
:root[data-theme='dark'] .ff-console-tool {
  color: #e4e4e7;
}
.ff-console-tool:hover:not(:disabled) {
  background: #f4f4f5;
}
.ff-console-tool:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.ff-console-tool:disabled:hover {
  background: transparent;
}
:root[data-theme='dark'] .ff-console-tool:hover:not(:disabled) {
  background: #2a3140;
}
.ff-tool-icon-wrap,
.ff-menu-icon-wrap {
  position: relative;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.ff-tool-label {
  font-size: 12px;
  line-height: 1.2;
  font-weight: 500;
  color: #52525b;
  white-space: nowrap;
}
:root[data-theme='dark'] .ff-tool-label {
  color: #a1a1aa;
}
.ff-console-icon-btn {
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #3f3f46;
  display: grid;
  place-items: center;
  cursor: pointer;
}
:root[data-theme='dark'] .ff-console-icon-btn {
  color: #e4e4e7;
}
.ff-console-icon-btn:hover:not(:disabled) {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-console-icon-btn:hover:not(:disabled) {
  background: #2a3140;
}
.ff-console-icon-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.ff-console-tool :deep(.icon),
.ff-console-icon-btn :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-console-tool :deep(.icon svg),
.ff-console-icon-btn :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}
.ff-diamond {
  position: absolute;
  top: -3px;
  right: -5px;
  width: 7px;
  height: 7px;
  background: var(--primary);
  transform: rotate(45deg);
  border-radius: 1px;
  box-shadow: 0 0 0 1.5px #fff;
}
:root[data-theme='dark'] .ff-diamond {
  box-shadow: 0 0 0 1.5px #1e2330;
}
.ff-more {
  position: relative;
}
.ff-more-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 2;
  min-width: 168px;
  padding: 8px;
  border-radius: 16px;
  border: 1px solid #e8e8ec;
  background: #fff;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.12);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
:root[data-theme='dark'] .ff-more-menu {
  border-color: #4b5568;
  background: #1e2330;
}
.ff-more-menu button {
  width: 100%;
  height: 40px;
  border: none;
  border-radius: 9px;
  background: transparent;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  padding: 0 10px;
  font-size: 13px;
  color: #3f3f46;
  cursor: pointer;
}
:root[data-theme='dark'] .ff-more-menu button {
  color: #e4e4e7;
}
.ff-more-menu button:hover:not(:disabled) {
  background: #f4f4f5;
}
.ff-more-menu button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
:root[data-theme='dark'] .ff-more-menu button:hover:not(:disabled) {
  background: #2a3140;
}
.ff-more-menu :deep(.icon) {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  display: inline-flex;
}
.ff-more-menu :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>

<style>
.ff-video-fs-mask {
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: grid;
  place-items: center;
  padding: 32px;
  background: rgba(9, 10, 15, 0.72);
}
.ff-video-fs-player {
  max-width: min(960px, 100%);
  max-height: 90vh;
  border-radius: 16px;
  background: #000;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35);
}
.ff-video-fs-close {
  position: absolute;
  top: 20px;
  right: 20px;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 12px;
  background: #ffffff;
  color: #18181b;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-video-fs-close .icon {
  width: 18px;
  height: 18px;
  display: inline-flex;
}
.ff-video-fs-close .icon svg {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}
</style>
