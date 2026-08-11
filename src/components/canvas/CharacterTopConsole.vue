<script setup lang="ts">
/** 角色节点 · 顶部操作栏（按 kind 独立） */
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import CharacterToolDialog from '@/components/canvas/edit/CharacterToolDialog.vue'
import CharacterMakeupPanel from '@/components/canvas/edit/CharacterMakeupPanel.vue'
import CharacterPortraitPanel from '@/components/canvas/edit/CharacterPortraitPanel.vue'
import ImageLightingPanel from '@/components/canvas/edit/ImageLightingPanel.vue'
import ImageLensPanel from '@/components/canvas/edit/ImageLensPanel.vue'
import SharedImageToolPanels from '@/components/canvas/edit/SharedImageToolPanels.vue'
import { CANVAS_FLOAT_GAP } from '@/canvas/floatLayout'
import { useNodeFloatAnchor } from '@/canvas/useNodeFloatAnchor'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import {
  SHARED_CHARACTER_MORE_ITEMS,
  SHARED_MEDIA_TOOL_MASKS,
  isSharedImageTool,
  mediaToolNeedsImage,
} from '@/canvas/sharedImageTools'
import { useMediaConsoleTools } from '@/canvas/useMediaConsoleTools'
import { canvasBranchTitle } from '@/canvas/branchTitle'
import {
  CHARACTER_TOOL_RATIO,
  randomCharacterToolImage,
  type CharacterToolId,
} from '@/data/mock/character-tool-images'
import {
  randomMakeupResultImage,
  type MakeupGeneratePayload,
} from '@/data/mock/character-makeup'
import {
  randomPortraitResultImage,
  type PortraitGeneratePayload,
} from '@/data/mock/character-portrait'
import type { CanvasFlowNode } from '@/types/canvas'

const DIALOG_TOOLS: readonly CharacterToolId[] = ['threeView', 'closeup', 'expressionGrid']

const props = defineProps<{ node: CanvasFlowNode }>()
const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()

const moreOpen = ref(false)
const moreRoot = ref<HTMLElement | null>(null)
const fullscreen = ref(false)
const activeTool = ref<CharacterToolId | null>(null)
const makeupOpen = ref(false)
const portraitOpen = ref(false)
const mediaUrl = computed(() => props.node.data.mediaUrl || props.node.data.thumbUrl || '')
const hasMedia = computed(() => !!mediaUrl.value)
const nodeId = computed(() => props.node.id)
const sourceTitle = computed(() => props.node.data.title || '')
const toolDialogOpen = computed(() => activeTool.value !== null)
const fallbackRatio = computed(() => props.node.data.ratio || '9:16')
const prompt = computed(() => props.node.data.prompt)

/** 下游角色结果：`张三-角色三视图` */
function branchTitle(toolLabel: string) {
  return canvasBranchTitle(sourceTitle.value, toolLabel)
}

const {
  panoramaOpen,
  upscaleOpen,
  cropOpen,
  rotateOpen,
  analyzeOpen,
  cutoutOpen,
  outpaintOpen,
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
  onLightingGenerate,
  onLensGenerate,
} = useMediaConsoleTools({
  nodeId,
  imageUrl: mediaUrl,
  hasImage: hasMedia,
  resultKind: 'character',
  fallbackRatio,
  prompt,
  sourceTitle,
})

/** 主栏：角色专属 + 打光 / 镜头 / 超分；裁剪、旋转进「更多」 */
const tools = [
  { id: 'threeView', icon: 'threeView' },
  { id: 'closeup', icon: 'closeup' },
  { id: 'expressionGrid', icon: 'grid9' },
  { id: 'makeup', icon: 'wand' },
  { id: 'portrait', icon: 'user' },
  { id: 'lighting', icon: 'lamp' },
  { id: 'lens', icon: 'cameraLens' },
  { id: 'upscale', icon: 'sparkle', badge: true },
] as const

const menuItems = SHARED_CHARACTER_MORE_ITEMS

const utils = [
  { id: 'edit', icon: 'pencil' },
  { id: 'download', icon: 'download' },
  { id: 'expand', icon: 'expand' },
] as const

const { anchor } = useNodeFloatAnchor({
  nodeId,
  enabled: computed(() => true),
  side: 'above',
  hideWhenMasks: [
    '.ff-character-fs-mask',
    '.ff-char-tool-mask',
    '.ff-makeup-mask',
    '.ff-portrait-mask',
    ...SHARED_MEDIA_TOOL_MASKS,
  ],
  extraDeps: hasMedia,
})

function isDialogTool(id: string): id is CharacterToolId {
  return (DIALOG_TOOLS as readonly string[]).includes(id)
}

function needsMedia(id: string) {
  return (
    isDialogTool(id) ||
    id === 'makeup' ||
    id === 'portrait' ||
    id === 'lighting' ||
    id === 'lens' ||
    mediaToolNeedsImage(id) ||
    isSharedImageTool(id)
  )
}

function soon() {
  window.alert(t('canvas.characterConsole.comingSoon'))
}

function onTool(id: string) {
  if (isDialogTool(id)) {
    if (!hasMedia.value) return
    activeTool.value = id
    return
  }
  if (id === 'makeup') {
    if (!hasMedia.value) return
    makeupOpen.value = true
    return
  }
  if (id === 'portrait') {
    if (!hasMedia.value) return
    portraitOpen.value = true
    return
  }
  if (tryOpenMediaTool(id)) return
  soon()
}

function onMenu(id: string) {
  moreOpen.value = false
  if (tryOpenMediaTool(id)) return
  soon()
}

function onToolGenerate(payload: { model: string }) {
  const tool = activeTool.value
  if (!tool || !hasMedia.value) return
  const url = randomCharacterToolImage(tool, mediaUrl.value)
  const toolLabel = t(`canvas.characterTools.${tool}.resultTitle`)
  bridge?.addPortNode?.(props.node.id, 'out', 'character', undefined, {
    title: branchTitle(toolLabel),
    mediaUrl: url,
    thumbUrl: url,
    ratio: CHARACTER_TOOL_RATIO[tool],
    model: payload.model,
    status: 'ready',
  })
  activeTool.value = null
}

function onMakeupGenerate(payload: MakeupGeneratePayload) {
  if (!hasMedia.value) return
  console.log('[canvas makeup]', payload)
  const url = randomMakeupResultImage(mediaUrl.value)
  const styleTitle =
    payload.custom
      ? t('canvas.characterMakeup.custom')
      : t(`canvas.characterMakeup.styles.${payload.styleNameKey}`)
  const toolLabel = `${t('canvas.characterMakeup.resultTitle')}·${styleTitle}`
  bridge?.addPortNode?.(props.node.id, 'out', 'character', undefined, {
    title: branchTitle(toolLabel),
    mediaUrl: url,
    thumbUrl: url,
    ratio: '9:16',
    model: payload.model,
    resolution: payload.resolution,
    status: 'ready',
  })
  makeupOpen.value = false
}

function onPortraitGenerate(payload: PortraitGeneratePayload) {
  if (!hasMedia.value) return
  console.log('[canvas portrait]', payload)
  const url = randomPortraitResultImage(mediaUrl.value)
  const presetTitle = t(`canvas.characterPortrait.presets.${payload.presetId}.title`)
  const toolLabel = `${t('canvas.characterPortrait.resultTitle')}·${presetTitle}`
  bridge?.addPortNode?.(props.node.id, 'out', 'character', undefined, {
    title: branchTitle(toolLabel),
    mediaUrl: url,
    thumbUrl: url,
    ratio: '9:16',
    resolution: payload.resolution,
    status: 'ready',
  })
  portraitOpen.value = false
}

function onDownload() {
  if (!mediaUrl.value) return
  const a = document.createElement('a')
  a.href = mediaUrl.value
  a.download = `${props.node.data.title || 'character'}.png`
  a.target = '_blank'
  a.rel = 'noopener'
  a.click()
}

function onUtil(id: string) {
  if (id === 'download') return onDownload()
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
      class="ff-character-console nodrag nopan nowheel"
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
        class="ff-character-tool"
        :title="t(`canvas.characterConsole.tools.${item.id}`)"
        :disabled="needsMedia(item.id) && !hasMedia"
        @click="onTool(item.id)"
      >
        <span class="ff-character-icon">
          <NavIcon :name="item.icon" />
          <i v-if="'badge' in item && item.badge" class="ff-character-gem" />
        </span>
        <span>{{ t(`canvas.characterConsole.tools.${item.id}`) }}</span>
      </button>

      <div ref="moreRoot" class="ff-character-more">
        <button
          type="button"
          class="ff-character-icon-button"
          :title="t('canvas.characterConsole.tools.more')"
          :aria-expanded="moreOpen"
          @click="moreOpen = !moreOpen"
        >
          <NavIcon name="moreHoriz" />
        </button>
        <div v-if="moreOpen" class="ff-character-menu" role="menu">
          <button
            v-for="item in menuItems"
            :key="item.id"
            type="button"
            role="menuitem"
            :disabled="!hasMedia"
            @click="onMenu(item.id)"
          >
            <NavIcon :name="item.icon" />
            {{ t(`canvas.characterConsole.menu.${item.id}`) }}
          </button>
        </div>
      </div>

      <i class="ff-character-divider" />

      <button
        v-for="item in utils"
        :key="item.id"
        type="button"
        class="ff-character-icon-button"
        :title="t(`canvas.characterConsole.utils.${item.id}`)"
        :disabled="(item.id === 'download' || item.id === 'expand') && !hasMedia"
        @click="onUtil(item.id)"
      >
        <NavIcon :name="item.icon" />
      </button>
    </div>

    <div
      v-if="fullscreen && hasMedia"
      class="ff-character-fs-mask"
      role="presentation"
      @click.self="closeFullscreen"
    >
      <button type="button" class="ff-character-fs-close" :title="t('common.close')" @click="closeFullscreen">
        <NavIcon name="close" />
      </button>
      <img :src="mediaUrl" :alt="node.data.title || ''" />
    </div>
  </Teleport>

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
  <ImageLightingPanel
    :open="lightingOpen"
    :node-id="node.id"
    :image-url="mediaUrl"
    @close="lightingOpen = false"
    @generate="onLightingGenerate"
  />
  <ImageLensPanel
    :open="lensOpen"
    :node-id="node.id"
    :image-url="mediaUrl"
    @close="lensOpen = false"
    @generate="onLensGenerate"
  />
  <CharacterToolDialog
    :open="toolDialogOpen"
    :image-url="mediaUrl"
    :title="activeTool ? t(`canvas.characterTools.${activeTool}.title`) : ''"
    :generate-label="activeTool ? t(`canvas.characterTools.${activeTool}.generate`) : ''"
    :initial-model="node.data.model"
    @close="activeTool = null"
    @generate="onToolGenerate"
  />
  <CharacterMakeupPanel
    :open="makeupOpen"
    :image-url="mediaUrl"
    :initial-model="node.data.model"
    @close="makeupOpen = false"
    @generate="onMakeupGenerate"
  />
  <CharacterPortraitPanel
    :open="portraitOpen"
    @close="portraitOpen = false"
    @generate="onPortraitGenerate"
  />
</template>

<style scoped>
.ff-character-console {
  position: fixed;
  z-index: 1100;
  display: flex;
  align-items: center;
  gap: 2px;
  width: max-content;
  max-width: calc(100vw - 16px);
  min-height: 52px;
  padding: 6px 8px;
  border: 1px solid #e8e8ec;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.1);
}
.ff-character-tool {
  height: 38px;
  padding: 0 7px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #27272a;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}
.ff-character-tool:hover,
.ff-character-icon-button:hover:not(:disabled) {
  background: #f4f4f5;
}
.ff-character-tool:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.ff-character-icon {
  position: relative;
  width: 17px;
  height: 17px;
  display: grid;
  place-items: center;
}
.ff-character-gem {
  position: absolute;
  top: -3px;
  right: -4px;
  width: 7px;
  height: 7px;
  border-radius: 1px;
  background: var(--ff-credit-gem, #8b5cf6);
  transform: rotate(45deg);
  box-shadow: 0 0 0 1.5px #fff;
}
.ff-character-more {
  position: relative;
}
.ff-character-icon-button {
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
.ff-character-icon-button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.ff-character-divider {
  width: 1px;
  height: 24px;
  margin: 0 4px;
  background: #e4e4e7;
}
.ff-character-menu {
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
.ff-character-menu button {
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
.ff-character-menu button:hover {
  background: #f4f4f5;
}
.ff-character-menu button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.ff-character-tool :deep(.icon),
.ff-character-icon-button :deep(.icon),
.ff-character-menu :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-character-tool :deep(svg),
.ff-character-icon-button :deep(svg),
.ff-character-menu :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
:root[data-theme='dark'] .ff-character-console,
:root[data-theme='dark'] .ff-character-menu {
  border-color: #4b5568;
  background: #1e2330;
}
:root[data-theme='dark'] .ff-character-tool,
:root[data-theme='dark'] .ff-character-icon-button,
:root[data-theme='dark'] .ff-character-menu button {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-character-tool:hover,
:root[data-theme='dark'] .ff-character-icon-button:hover:not(:disabled),
:root[data-theme='dark'] .ff-character-menu button:hover {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-character-gem {
  box-shadow: 0 0 0 1.5px #1e2330;
}
</style>

<style>
.ff-character-fs-mask {
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: grid;
  place-items: center;
  padding: 32px;
  background: rgba(9, 10, 15, 0.72);
}
.ff-character-fs-mask img {
  max-width: min(920px, 100%);
  max-height: 90vh;
  border-radius: 16px;
  object-fit: contain;
}
.ff-character-fs-close {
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
