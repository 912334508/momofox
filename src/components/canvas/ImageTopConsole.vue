<script setup lang="ts">
/**
 * 图片 / 道具节点 · 共用顶部操作栏
 * 工具与弹窗走 useMediaConsoleTools + SharedImageToolPanels，结果节点与源 kind 一致。
 */
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import ImageInpaintPanel from '@/components/canvas/edit/ImageInpaintPanel.vue'
import ImageLightingPanel from '@/components/canvas/edit/ImageLightingPanel.vue'
import ImageLensPanel from '@/components/canvas/edit/ImageLensPanel.vue'
import SharedImageToolPanels from '@/components/canvas/edit/SharedImageToolPanels.vue'
import PanoramaFullscreen from '@/components/canvas/edit/PanoramaFullscreen.vue'
import { CANVAS_FLOAT_GAP } from '@/canvas/floatLayout'
import { useNodeFloatAnchor } from '@/canvas/useNodeFloatAnchor'
import {
  SHARED_MEDIA_MORE_ITEMS,
  SHARED_MEDIA_TOOL_MASKS,
  SHARED_MEDIA_TOOLBAR_ITEMS,
  SHARED_MEDIA_UTIL_ITEMS,
  mediaToolNeedsImage,
} from '@/canvas/sharedImageTools'
import { useMediaConsoleTools } from '@/canvas/useMediaConsoleTools'
import { isPanoramaMedia } from '@/canvas/panorama'
import { imageConfigFromData, imageConfigToDataPatch, propConfigFromData } from '@/canvas/workflow'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import type { CanvasFlowNode, CanvasNodeKind } from '@/types/canvas'

const props = defineProps<{
  node: CanvasFlowNode
}>()

const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()

const fileInputRef = ref<HTMLInputElement | null>(null)
const moreOpen = ref(false)
const moreRoot = ref<HTMLElement | null>(null)
const fullscreen = ref(false)
let objectUrl: string | null = null

const toolItems = SHARED_MEDIA_TOOLBAR_ITEMS
const moreMenuItems = SHARED_MEDIA_MORE_ITEMS
const utilItems = SHARED_MEDIA_UTIL_ITEMS

const nodeKind = computed<Extract<CanvasNodeKind, 'image' | 'prop'>>(() =>
  props.node.type === 'prop' ? 'prop' : 'image',
)
const config = computed(() =>
  nodeKind.value === 'prop'
    ? propConfigFromData(props.node.data)
    : imageConfigFromData(props.node.data),
)
const imageUrl = computed(() => config.value.mediaUrl || config.value.thumbUrl || '')
const hasImage = computed(() => !!imageUrl.value)
const isPanorama = computed(() => isPanoramaMedia(props.node.data))
const nodeId = computed(() => props.node.id)
const fallbackRatio = computed(() => config.value.ratio || '16:9')
const prompt = computed(() => config.value.prompt)

const {
  panoramaOpen,
  upscaleOpen,
  cropOpen,
  rotateOpen,
  analyzeOpen,
  cutoutOpen,
  outpaintOpen,
  inpaintOpen,
  lightingOpen,
  lensOpen,
  tryOpenMediaTool,
  onPanoramaGenerate,
  onUpscaleGenerate,
  onCropApply,
  onRotateApply,
  onAnalyzeGenerate,
  onCutoutGenerate,
  onOutpaintGenerate,
  onInpaintGenerate,
  onLightingGenerate,
  onLensGenerate,
} = useMediaConsoleTools({
  nodeId,
  imageUrl,
  hasImage,
  resultKind: nodeKind,
  fallbackRatio,
  prompt,
})

const { anchor } = useNodeFloatAnchor({
  nodeId,
  enabled: computed(() => true),
  side: 'above',
  hideWhenMasks: [...SHARED_MEDIA_TOOL_MASKS],
  extraDeps: hasImage,
})

function patch(patch: Parameters<typeof imageConfigToDataPatch>[0], persist = true) {
  bridge?.onUpdateData(props.node.id, imageConfigToDataPatch(patch), persist)
}

function pickUpload() {
  moreOpen.value = false
  fileInputRef.value?.click()
}

function onAssetLib() {
  moreOpen.value = false
  window.alert(t('canvas.imageConsole.assetLibSoon'))
}

function onMoreMenu(id: string) {
  moreOpen.value = false
  if (id === 'upload') {
    pickUpload()
    return
  }
  if (id === 'assetLib') {
    onAssetLib()
    return
  }
  if (tryOpenMediaTool(id)) return
  window.alert(t('canvas.imageConsole.comingSoon'))
}

function onFileChange(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = URL.createObjectURL(file)
  patch({
    mediaUrl: objectUrl,
    thumbUrl: objectUrl,
    title: file.name.replace(/\.[^.]+$/, '') || file.name,
    status: 'ready',
  })
  input.value = ''
}

function onDownload() {
  const url = imageUrl.value
  if (!url) return
  const a = document.createElement('a')
  a.href = url
  a.download = `${config.value.title || nodeKind.value}.png`
  a.target = '_blank'
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

function openFullscreen() {
  if (!hasImage.value) return
  fullscreen.value = true
  document.body.style.overflow = 'hidden'
}

function closeFullscreen() {
  fullscreen.value = false
  document.body.style.removeProperty('overflow')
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
  window.alert(t('canvas.imageConsole.comingSoon'))
}

function onTool(id: string) {
  if (tryOpenMediaTool(id)) return
  window.alert(t('canvas.imageConsole.comingSoon'))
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
  if (objectUrl) URL.revokeObjectURL(objectUrl)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-show="anchor.visible"
      class="ff-image-console nodrag nopan nowheel"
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
          :title="t(`canvas.imageConsole.tools.${item.id}`)"
          :disabled="mediaToolNeedsImage(item.id) && !hasImage"
          @click="onTool(item.id)"
        >
          <span class="ff-tool-icon-wrap">
            <NavIcon :name="item.icon" />
            <i v-if="'badge' in item && item.badge" class="ff-diamond" aria-hidden="true" />
          </span>
          <span class="ff-tool-label">{{ t(`canvas.imageConsole.tools.${item.id}`) }}</span>
        </button>

        <div ref="moreRoot" class="ff-more">
          <button
            type="button"
            class="ff-console-icon-btn"
            :title="t('canvas.imageConsole.tools.more')"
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
              :disabled="mediaToolNeedsImage(item.id) && !hasImage"
              @click="onMoreMenu(item.id)"
            >
              <NavIcon :name="item.icon" />
              {{
                item.id === 'upload' || item.id === 'assetLib'
                  ? t(`canvas.imageConsole.${item.id}`)
                  : t(`canvas.imageConsole.menu.${item.id}`)
              }}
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
          :title="t(`canvas.imageConsole.utils.${item.id}`)"
          :disabled="(item.id === 'download' || item.id === 'expand') && !hasImage"
          @click="onUtil(item.id)"
        >
          <NavIcon :name="item.icon" />
        </button>
      </div>

      <input
        ref="fileInputRef"
        type="file"
        accept="image/*"
        class="ff-file"
        @change="onFileChange"
      />
    </div>

    <div
      v-if="fullscreen && hasImage && !isPanorama"
      class="ff-image-fs-mask"
      role="presentation"
      @click.self="closeFullscreen"
    >
      <button
        type="button"
        class="ff-image-fs-close"
        :title="t('common.close')"
        @click="closeFullscreen"
      >
        <NavIcon name="close" />
      </button>
      <img class="ff-image-fs-img" :src="imageUrl" :alt="config.title || ''" />
    </div>
  </Teleport>

  <PanoramaFullscreen
    :open="fullscreen && hasImage && isPanorama"
    :image-url="imageUrl"
    :title="config.title"
    @close="closeFullscreen"
  />

  <SharedImageToolPanels
    :node-id="node.id"
    :image-url="imageUrl"
    :panorama-open="panoramaOpen"
    :upscale-open="upscaleOpen"
    :crop-open="cropOpen"
    :rotate-open="rotateOpen"
    :analyze-open="analyzeOpen"
    :cutout-open="cutoutOpen"
    :outpaint-open="outpaintOpen"
    @update:panorama-open="panoramaOpen = $event"
    @update:upscale-open="upscaleOpen = $event"
    @update:crop-open="cropOpen = $event"
    @update:rotate-open="rotateOpen = $event"
    @update:analyze-open="analyzeOpen = $event"
    @update:cutout-open="cutoutOpen = $event"
    @update:outpaint-open="outpaintOpen = $event"
    @panorama-generate="onPanoramaGenerate"
    @upscale-generate="onUpscaleGenerate"
    @crop-apply="onCropApply"
    @rotate-apply="onRotateApply"
    @analyze-generate="onAnalyzeGenerate"
    @cutout-generate="onCutoutGenerate"
    @outpaint-generate="onOutpaintGenerate"
  />
  <ImageInpaintPanel
    :open="inpaintOpen"
    :node-id="node.id"
    :node-kind="nodeKind"
    :image-url="imageUrl"
    :initial-prompt="config.prompt"
    :initial-model="config.model"
    @close="inpaintOpen = false"
    @generate="onInpaintGenerate"
  />
  <ImageLightingPanel
    :open="lightingOpen"
    :node-id="node.id"
    :image-url="imageUrl"
    @close="lightingOpen = false"
    @generate="onLightingGenerate"
  />
  <ImageLensPanel
    :open="lensOpen"
    :node-id="node.id"
    :image-url="imageUrl"
    @close="lensOpen = false"
    @generate="onLensGenerate"
  />
</template>

<style scoped>
.ff-image-console {
  position: fixed;
  z-index: 1100;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  width: max-content;
  max-width: min(920px, calc(100vw - 16px));
  padding: 8px 10px;
  border-radius: 16px;
  border: 1px solid #e8e8ec;
  background: #ffffff;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.1);
  pointer-events: auto;
}
:root[data-theme='dark'] .ff-image-console {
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
.ff-tool-icon-wrap {
  position: relative;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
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
  min-width: 150px;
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
.ff-more-menu button:hover {
  background: #f4f4f5;
}
.ff-more-menu button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
:root[data-theme='dark'] .ff-more-menu button:hover {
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
.ff-file {
  display: none;
}

</style>

<style>
.ff-image-fs-mask {
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: grid;
  place-items: center;
  padding: 32px;
  background: rgba(9, 10, 15, 0.72);
}
.ff-image-fs-img {
  max-width: min(920px, 100%);
  max-height: 90vh;
  border-radius: 16px;
  object-fit: contain;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35);
}
.ff-image-fs-close {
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
.ff-image-fs-close .icon {
  width: 18px;
  height: 18px;
  display: inline-flex;
}
.ff-image-fs-close .icon svg {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}
</style>
