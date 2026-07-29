<script setup lang="ts">
/** 角色节点 · 顶部操作栏（按 kind 独立） */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import { CANVAS_FLOAT_GAP } from '@/canvas/floatLayout'
import { useNodeFloatAnchor } from '@/canvas/useNodeFloatAnchor'
import type { CanvasFlowNode } from '@/types/canvas'

const props = defineProps<{ node: CanvasFlowNode }>()
const { t } = useI18n()

const moreOpen = ref(false)
const moreRoot = ref<HTMLElement | null>(null)
const fullscreen = ref(false)
const mediaUrl = computed(() => props.node.data.mediaUrl || props.node.data.thumbUrl || '')
const hasMedia = computed(() => !!mediaUrl.value)
const nodeId = computed(() => props.node.id)

const tools = [
  { id: 'threeView', icon: 'threeView' },
  { id: 'closeup', icon: 'closeup' },
  { id: 'expressionGrid', icon: 'grid9' },
  { id: 'makeup', icon: 'wand' },
  { id: 'expression', icon: 'closeup' },
  { id: 'portrait', icon: 'user' },
  { id: 'upscale', icon: 'sparkle', badge: true },
  { id: 'crop', icon: 'crop' },
  { id: 'rotate', icon: 'rotate' },
] as const

const menuItems = [
  { id: 'analyze', icon: 'fileText' },
  { id: 'cutout', icon: 'scissors' },
  { id: 'outpaint', icon: 'expand' },
] as const

const utils = [
  { id: 'edit', icon: 'pencil' },
  { id: 'download', icon: 'download' },
  { id: 'expand', icon: 'expand' },
] as const

const { anchor } = useNodeFloatAnchor({
  nodeId,
  enabled: computed(() => true),
  side: 'above',
  hideWhenMasks: ['.ff-character-fs-mask'],
  extraDeps: hasMedia,
})

function soon() {
  window.alert(t('canvas.characterConsole.comingSoon'))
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

function onMenu() {
  moreOpen.value = false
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
        @click="soon"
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
          <button v-for="item in menuItems" :key="item.id" type="button" role="menuitem" @click="onMenu">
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
  background: #8b5cf6;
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
