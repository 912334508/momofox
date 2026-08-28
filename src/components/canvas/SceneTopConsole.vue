<script setup lang="ts">
/** 场景节点 · 顶部操作栏（共用媒体工具 + 场景本地工具） */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import SharedImageToolPanels from '@/components/canvas/edit/SharedImageToolPanels.vue'
import PanoramaFullscreen from '@/components/canvas/edit/PanoramaFullscreen.vue'
import { CANVAS_FLOAT_GAP } from '@/canvas/floatLayout'
import { useNodeFloatAnchor } from '@/canvas/useNodeFloatAnchor'
import {
  SHARED_IMAGE_MORE_ITEMS,
  SHARED_IMAGE_TOOL_MASKS,
  SHARED_SCENE_TOOLBAR_ITEMS,
  isSharedImageTool,
} from '@/canvas/sharedImageTools'
import { useSharedImageTools } from '@/canvas/useSharedImageTools'
import { isPanoramaMedia } from '@/canvas/panorama'
import type { CanvasFlowNode } from '@/types/canvas'

const props = defineProps<{ node: CanvasFlowNode }>()
const { t } = useI18n()

const moreOpen = ref(false)
const moreRoot = ref<HTMLElement | null>(null)
const fullscreen = ref(false)
const mediaUrl = computed(() => props.node.data.mediaUrl || props.node.data.thumbUrl || '')
const hasMedia = computed(() => !!mediaUrl.value)
const isPanorama = computed(() => isPanoramaMedia(props.node.data))
const nodeId = computed(() => props.node.id)
const fallbackRatio = computed(() => props.node.data.ratio || '16:9')

const {
  panoramaOpen,
  upscaleOpen,
  cropOpen,
  rotateOpen,
  analyzeOpen,
  cutoutOpen,
  outpaintOpen,
  tryOpenSharedTool,
  onPanoramaGenerate,
  onUpscaleGenerate,
  onCropApply,
  onRotateApply,
  onAnalyzeGenerate,
  onCutoutGenerate,
  onOutpaintGenerate,
} = useSharedImageTools({
  nodeId,
  imageUrl: mediaUrl,
  hasImage: hasMedia,
  resultKind: 'scene',
  fallbackRatio,
})

const tools = SHARED_SCENE_TOOLBAR_ITEMS
const menuItems = SHARED_IMAGE_MORE_ITEMS

const utils = [
  { id: 'edit', icon: 'pencil' },
  { id: 'download', icon: 'download' },
  { id: 'expand', icon: 'expand' },
] as const

const { anchor } = useNodeFloatAnchor({
  nodeId,
  enabled: computed(() => true),
  side: 'above',
  hideWhenMasks: ['.ff-scene-fs-mask', '.ff-pano-fs-mask', ...SHARED_IMAGE_TOOL_MASKS],
  extraDeps: hasMedia,
})

function soon() {
  window.alert(t('canvas.sceneConsole.comingSoon'))
}

function onTool(id: string) {
  if (tryOpenSharedTool(id)) return
  soon()
}

function onMenu(id: string) {
  moreOpen.value = false
  if (tryOpenSharedTool(id)) return
  soon()
}

function download() {
  if (!mediaUrl.value) return
  const a = document.createElement('a')
  a.href = mediaUrl.value
  a.download = `${props.node.data.title || 'scene'}.png`
  a.target = '_blank'
  a.rel = 'noopener'
  a.click()
}

function onUtil(id: string) {
  if (id === 'download') return download()
  if (id === 'expand' && hasMedia.value) {
    fullscreen.value = true
    document.body.style.overflow = 'hidden'
    return
  }
  soon()
}

function closeFullscreen() {
  fullscreen.value = false
  document.body.style.removeProperty('overflow')
}

function onDocumentPointerDown(event: PointerEvent) {
  if (moreOpen.value && !moreRoot.value?.contains(event.target as Node)) moreOpen.value = false
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointerDown, true))
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  document.body.style.removeProperty('overflow')
})
</script>

<template>
  <Teleport to="body">
    <div
      v-show="anchor.visible"
      class="ff-scene-console nodrag nopan nowheel"
      :style="{
        top: `${anchor.top}px`,
        left: `${anchor.left}px`,
        transform: `translate(-50%, calc(-100% - ${CANVAS_FLOAT_GAP}px))`,
      }"
      @wheel.stop
      @mousedown.stop
    >
      <button
        v-for="item in tools"
        :key="item.id"
        type="button"
        class="ff-scene-tool"
        :title="t(`canvas.sceneConsole.tools.${item.id}`)"
        :disabled="isSharedImageTool(item.id) && !hasMedia"
        @click="onTool(item.id)"
      >
        <span class="ff-scene-tool-icon">
          <NavIcon :name="item.icon" />
          <i v-if="'badge' in item && item.badge" class="ff-scene-gem" />
        </span>
        <span>{{ t(`canvas.sceneConsole.tools.${item.id}`) }}</span>
      </button>

      <div ref="moreRoot" class="ff-scene-more">
        <button
          type="button"
          class="ff-scene-icon-button"
          :title="t('canvas.sceneConsole.tools.more')"
          :aria-expanded="moreOpen"
          @click="moreOpen = !moreOpen"
        >
          <NavIcon name="moreHoriz" />
        </button>
        <div v-if="moreOpen" class="ff-scene-menu" role="menu">
          <button
            v-for="item in menuItems"
            :key="item.id"
            type="button"
            role="menuitem"
            :disabled="!hasMedia"
            @click="onMenu(item.id)"
          >
            <NavIcon :name="item.icon" />
            {{ t(`canvas.sceneConsole.menu.${item.id}`) }}
          </button>
        </div>
      </div>

      <i class="ff-scene-divider" />

      <button
        v-for="item in utils"
        :key="item.id"
        type="button"
        class="ff-scene-icon-button"
        :title="t(`canvas.sceneConsole.utils.${item.id}`)"
        :disabled="(item.id === 'download' || item.id === 'expand') && !hasMedia"
        @click="onUtil(item.id)"
      >
        <NavIcon :name="item.icon" />
      </button>
    </div>

    <div
      v-if="fullscreen && hasMedia && !isPanorama"
      class="ff-scene-fs-mask"
      @click.self="closeFullscreen"
    >
      <button type="button" class="ff-scene-fs-close" :title="t('common.close')" @click="closeFullscreen">
        <NavIcon name="close" />
      </button>
      <img :src="mediaUrl" :alt="node.data.title || ''" />
    </div>
  </Teleport>

  <PanoramaFullscreen
    :open="fullscreen && hasMedia && isPanorama"
    :image-url="mediaUrl"
    :title="node.data.title"
    @close="closeFullscreen"
  />

  <SharedImageToolPanels
    :node-id="node.id"
    :image-url="mediaUrl"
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
</template>

<style scoped>
.ff-scene-console {
  position: fixed;
  z-index: 1100;
  display: flex;
  align-items: center;
  gap: 3px;
  width: max-content;
  max-width: calc(100vw - 16px);
  min-height: 52px;
  padding: 6px 8px;
  border: 1px solid #e8e8ec;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.1);
}
.ff-scene-tool {
  height: 38px;
  padding: 0 9px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #27272a;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
}
.ff-scene-tool:hover,
.ff-scene-icon-button:hover:not(:disabled) {
  background: #f4f4f5;
}
.ff-scene-tool:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.ff-scene-tool-icon {
  position: relative;
  width: 17px;
  height: 17px;
  display: grid;
  place-items: center;
}
.ff-scene-gem {
  position: absolute;
  top: -3px;
  right: -4px;
  width: 7px;
  height: 7px;
  border-radius: 1px;
  background: var(--primary);
  transform: rotate(45deg);
  box-shadow: 0 0 0 1.5px #fff;
}
.ff-scene-more {
  position: relative;
}
.ff-scene-icon-button {
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #27272a;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-scene-icon-button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.ff-scene-divider {
  width: 1px;
  height: 24px;
  margin: 0 5px;
  background: #e4e4e7;
}
.ff-scene-menu {
  position: absolute;
  top: calc(100% + 10px);
  right: -42px;
  z-index: 3;
  width: 150px;
  padding: 8px;
  border: 1px solid #e4e4e7;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 16px 36px rgba(15, 23, 42, 0.14);
}
.ff-scene-menu button {
  width: 100%;
  height: 40px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #27272a;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  cursor: pointer;
}
.ff-scene-menu button:hover {
  background: #f4f4f5;
}
.ff-scene-menu button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.ff-scene-tool :deep(.icon),
.ff-scene-icon-button :deep(.icon),
.ff-scene-menu :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-scene-tool :deep(svg),
.ff-scene-icon-button :deep(svg),
.ff-scene-menu :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
:root[data-theme='dark'] .ff-scene-console,
:root[data-theme='dark'] .ff-scene-menu {
  border-color: #4b5568;
  background: #1e2330;
}
:root[data-theme='dark'] .ff-scene-tool,
:root[data-theme='dark'] .ff-scene-icon-button,
:root[data-theme='dark'] .ff-scene-menu button {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-scene-tool:hover,
:root[data-theme='dark'] .ff-scene-icon-button:hover:not(:disabled),
:root[data-theme='dark'] .ff-scene-menu button:hover {
  background: #2a3140;
}
</style>

<style>
.ff-scene-fs-mask {
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: grid;
  place-items: center;
  padding: 32px;
  background: rgba(9, 10, 15, 0.72);
}
.ff-scene-fs-mask img {
  max-width: min(920px, 100%);
  max-height: 90vh;
  border-radius: 16px;
  object-fit: contain;
}
.ff-scene-fs-close {
  position: absolute;
  top: 20px;
  right: 20px;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 12px;
  background: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}
</style>
