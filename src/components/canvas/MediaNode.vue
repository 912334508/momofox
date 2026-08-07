<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Handle, Position } from '@vue-flow/core'
import CanvasNodeShell from '@/components/canvas/CanvasNodeShell.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import PanoramaFullscreen from '@/components/canvas/edit/PanoramaFullscreen.vue'
import { isPanoramaMedia } from '@/canvas/panorama'
import type { CanvasNodeData, CanvasNodeKind } from '@/types/canvas'
import { defaultSizeFor } from '@/types/canvas'

const props = defineProps<{
  id: string
  type?: string
  data: CanvasNodeData
  selected?: boolean
}>()

type CanvasBridge = {
  selectedNodeId: Ref<string | null>
  onDelete: (nodeId: string) => void
}

const bridge = inject<CanvasBridge | null>('ffCanvas', null)

const { t } = useI18n()

const isActive = computed(
  () => props.selected === true || bridge?.selectedNodeId.value === props.id,
)

const kind = computed(() => (props.type || 'image') as CanvasNodeKind)
const data = computed(() => props.data)
const defaultSize = computed(() => defaultSizeFor(kind.value))

const nodeWidth = computed(() => props.data.width ?? defaultSize.value.width)
const nodeHeight = computed(() => props.data.height ?? defaultSize.value.height)

const placeholderLabel = computed(() => {
  const key = `canvas.placeholder.${kind.value}`
  const translated = t(key)
  return translated === key ? t('canvas.placeholderImage') : translated
})

const isPlaceholderKind = computed(
  () =>
    kind.value === 'character' ||
    kind.value === 'scene' ||
    kind.value === 'director3d',
)

const hasMedia = computed(() => !!(props.data.mediaUrl || props.data.thumbUrl))
const mediaUrl = computed(() => props.data.mediaUrl || props.data.thumbUrl || '')
const videoUrl = computed(() => props.data.mediaUrl || '')
const videoPoster = computed(() => props.data.thumbUrl || '')
const hasVideo = computed(() => !!videoUrl.value)
const isPanorama = computed(() => isPanoramaMedia(props.data))

/** 节点底部：优先显示「由哪项功能生成」 */
const footCaption = computed(() => {
  const action = props.data.sourceAction
  if (action) {
    const key = `canvas.sourceAction.${action}`
    const translated = t(key)
    return translated === key ? action : translated
  }
  if (
    (kind.value === 'character' || kind.value === 'scene') &&
    hasMedia.value &&
    props.data.title
  ) {
    return props.data.title
  }
  return ''
})

const showCaption = computed(() => !!footCaption.value)

const panoramaOpen = ref(false)
const videoPlayerOpen = ref(false)

function openPanorama() {
  if (!hasMedia.value || !isPanorama.value) return
  panoramaOpen.value = true
  document.body.style.overflow = 'hidden'
}

function closePanorama() {
  panoramaOpen.value = false
  document.body.style.removeProperty('overflow')
}

/** 停在首帧，节点内不自动播放 */
function onVideoPreviewReady(ev: Event) {
  const el = ev.target as HTMLVideoElement
  try {
    if (el.currentTime < 0.05) el.currentTime = 0.04
    el.pause()
  } catch {
    /* seek 可能被浏览器策略打断，忽略 */
  }
}

function openVideoPlayer() {
  if (!hasVideo.value) return
  videoPlayerOpen.value = true
  document.body.style.overflow = 'hidden'
}

function closeVideoPlayer() {
  videoPlayerOpen.value = false
  document.body.style.removeProperty('overflow')
}

function onBodyDblClick() {
  if (kind.value === 'video' && hasVideo.value) {
    openVideoPlayer()
    return
  }
  if (isPanorama.value) openPanorama()
}

onBeforeUnmount(() => {
  document.body.style.removeProperty('overflow')
})
</script>

<template>
  <CanvasNodeShell
    :id="id"
    :kind="kind"
    :selected="isActive"
    :width="nodeWidth"
    :height="nodeHeight"
    :min-width="180"
    :min-height="140"
    root-class="ff-media-node"
    :class="[`kind-${kind}`]"
  >
    <template v-if="kind === 'video'" #extra-handles>
      <Handle
        id="firstFrame"
        class="ff-handle ff-handle-frame"
        type="target"
        :position="Position.Left"
        :style="{ top: '62%' }"
      />
      <Handle
        id="lastFrame"
        class="ff-handle ff-handle-frame"
        type="target"
        :position="Position.Left"
        :style="{ top: '78%' }"
      />
    </template>

    <template #header>
      <div class="ff-node-head">
        <span class="ff-kind">{{ t(`canvas.kind.${kind}`) }}</span>
        <span v-if="isPanorama" class="ff-pano-tag">{{ t('canvas.panoramaViewer.title') }}</span>
        <span v-if="data.status === 'running'" class="ff-status">{{ t('canvas.generating') }}</span>
        <button
          type="button"
          class="ff-delete nodrag nopan"
          :title="t('canvas.deleteNode')"
          @click.stop="bridge?.onDelete(props.id)"
        >
          ×
        </button>
      </div>
    </template>

    <template #body>
      <div
        class="ff-node-body"
        :class="{ 'has-caption': showCaption, panorama: isPanorama }"
        @dblclick.stop="onBodyDblClick"
      >
        <template v-if="kind === 'video'">
          <template v-if="hasVideo">
            <video
              class="ff-video-frame"
              :src="videoUrl"
              :poster="videoPoster || undefined"
              muted
              playsinline
              preload="metadata"
              @loadeddata="onVideoPreviewReady"
              @loadedmetadata="onVideoPreviewReady"
            />
            <button
              type="button"
              class="ff-video-play nodrag nopan"
              :title="t('canvas.videoConsole.play')"
              :aria-label="t('canvas.videoConsole.play')"
              @click.stop="openVideoPlayer"
              @mousedown.stop
              @pointerdown.stop
            >
              <NavIcon name="play" />
            </button>
          </template>
          <div v-else class="ff-empty ff-empty-video">▶</div>
        </template>
        <template v-else-if="kind === 'audio'">
          <div v-if="data.mediaUrl" class="ff-audio-body">
            <span class="ff-audio-ico" aria-hidden="true">♪</span>
            <audio class="ff-audio-el nodrag nopan" :src="data.mediaUrl" controls preload="metadata" />
          </div>
          <div v-else class="ff-empty ff-empty-audio">♪</div>
        </template>
        <template v-else-if="isPlaceholderKind">
          <img
            v-if="data.mediaUrl || data.thumbUrl"
            :src="data.mediaUrl || data.thumbUrl"
            :alt="data.title || ''"
          />
          <div v-else class="ff-empty">{{ placeholderLabel }}</div>
          <span v-if="isPanorama && hasMedia" class="ff-pano-hint">
            {{ t('canvas.panoramaViewer.dblclickHint') }}
          </span>
        </template>
        <template v-else>
          <div class="ff-empty">{{ placeholderLabel }}</div>
        </template>
      </div>
      <p v-if="showCaption" class="ff-media-caption">{{ footCaption }}</p>

      <PanoramaFullscreen
        :open="panoramaOpen && hasMedia"
        :image-url="mediaUrl"
        :title="data.title"
        @close="closePanorama"
      />

      <Teleport to="body">
        <div
          v-if="videoPlayerOpen && hasVideo"
          class="ff-video-player-mask"
          role="dialog"
          :aria-label="t('canvas.videoConsole.playerTitle')"
          @click.self="closeVideoPlayer"
        >
          <button
            type="button"
            class="ff-video-player-close"
            :title="t('common.close')"
            @click="closeVideoPlayer"
          >
            <NavIcon name="close" />
          </button>
          <video
            class="ff-video-player"
            :src="videoUrl"
            :poster="videoPoster || undefined"
            controls
            autoplay
            playsinline
          />
        </div>
      </Teleport>
    </template>
  </CanvasNodeShell>
</template>

<style scoped>
.ff-media-node {
  min-width: 180px;
  min-height: 140px;
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  border: 1px solid color-mix(in srgb, var(--text) 8%, transparent);
  background: #f9f9f9;
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.06);
  color: #3f3f46;
  font-size: var(--ff-node-font-size);
}
:root[data-theme='dark'] .ff-media-node {
  background: #1e2330;
  border: 1.5px solid #4b5568;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  color: #f4f4f5;
}
.ff-media-node.selected {
  border-color: color-mix(in srgb, var(--nav-active-solid) 55%, #e5e5e5);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--nav-active-solid) 35%, transparent),
    0 8px 24px rgba(15, 23, 42, 0.08);
}
:root[data-theme='dark'] .ff-media-node.selected {
  border-color: #818cf8;
  box-shadow: 0 0 0 1px rgba(129, 140, 248, 0.35), 0 10px 28px rgba(0, 0, 0, 0.5);
}
.ff-node-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px 6px;
  gap: 8px;
  flex-shrink: 0;
  cursor: grab;
}
.ff-node-head:active {
  cursor: grabbing;
}
.ff-kind {
  color: #71717a;
  font-size: 0.9em;
  margin-right: auto;
}
:root[data-theme='dark'] .ff-kind {
  color: #a1a1aa;
}
.ff-pano-tag {
  padding: 1px 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--nav-active-solid, #6366f1) 14%, transparent);
  color: var(--nav-active-solid, #6366f1);
  font-size: 0.8em;
  font-weight: 700;
}
.ff-status {
  font-size: 0.85em;
  color: #c88a5e;
}
:root[data-theme='dark'] .ff-status {
  color: var(--accent);
}
.ff-delete {
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #a1a1aa;
  cursor: pointer;
  line-height: 1;
  font-size: 1.1em;
}
.ff-delete:hover {
  background: #f4f4f5;
  color: #18181b;
}
:root[data-theme='dark'] .ff-delete:hover {
  background: #2a3140;
  color: #f4f4f5;
}
.ff-node-body {
  position: relative;
  flex: 1;
  min-height: 0;
  margin: 0 10px 10px;
  border-radius: 14px;
  overflow: hidden;
  background: #ececef;
}
.ff-node-body.has-caption {
  margin-bottom: 4px;
}
.ff-node-body.panorama {
  cursor: zoom-in;
}
.ff-node-body img,
.ff-node-body video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-video-frame {
  pointer-events: none;
  background: #111;
}
.ff-video-play {
  position: absolute;
  right: 10px;
  bottom: 10px;
  z-index: 2;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 999px;
  display: grid;
  place-items: center;
  padding: 0 0 0 2px;
  cursor: pointer;
  color: #fff;
  background: rgba(15, 18, 26, 0.72);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(8px);
  transition: transform 0.15s ease, background 0.15s ease;
}
.ff-video-play:hover {
  background: rgba(15, 18, 26, 0.9);
  transform: scale(1.06);
}
.ff-video-play :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-video-play :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: currentColor;
  stroke: none;
}
.ff-empty {
  width: 100%;
  height: 100%;
  min-height: 120px;
  display: grid;
  place-items: center;
  color: #a1a1aa;
  font-size: 0.9em;
  text-align: center;
  padding: 12px;
}
.ff-empty-video,
.ff-empty-audio {
  font-size: 1.85em;
  opacity: 0.5;
}
.ff-audio-body {
  width: 100%;
  height: 100%;
  min-height: 120px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 12px;
  box-sizing: border-box;
  background: linear-gradient(160deg, #ececef 0%, #e4e4e7 100%);
}
:root[data-theme='dark'] .ff-audio-body {
  background: linear-gradient(160deg, #1a1f2b 0%, #151922 100%);
}
.ff-audio-ico {
  font-size: 1.85em;
  opacity: 0.45;
  line-height: 1;
}
.ff-audio-el {
  width: 100%;
  max-width: 220px;
  height: 32px;
}
.ff-pano-hint {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 8px;
  padding: 5px 8px;
  border-radius: 8px;
  background: rgba(15, 18, 26, 0.62);
  color: #fff;
  font-size: 0.8em;
  line-height: 1.3;
  text-align: center;
  pointer-events: none;
  backdrop-filter: blur(6px);
}
.ff-media-caption {
  margin: 0 12px 10px;
  font-size: 0.9em;
  font-weight: 500;
  color: #52525b;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
:root[data-theme='dark'] .ff-media-caption {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-node-body {
  background: #151922;
}
</style>

<style>
.ff-video-player-mask {
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: grid;
  place-items: center;
  padding: 32px;
  background: rgba(9, 10, 15, 0.72);
}
.ff-video-player {
  max-width: min(960px, 100%);
  max-height: 90vh;
  width: min(960px, 100%);
  border-radius: 16px;
  background: #000;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35);
}
.ff-video-player-close {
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
.ff-video-player-close .icon {
  width: 18px;
  height: 18px;
  display: inline-flex;
}
.ff-video-player-close .icon svg {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}
</style>
