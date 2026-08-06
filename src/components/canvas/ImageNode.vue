<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import CanvasNodeShell from '@/components/canvas/CanvasNodeShell.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import PanoramaFullscreen from '@/components/canvas/edit/PanoramaFullscreen.vue'
import { isPanoramaMedia } from '@/canvas/panorama'
import {
  imageConfigFromData,
  propConfigFromData,
} from '@/canvas/workflow'
import { defaultSizeFor } from '@/types/canvas'
import type { CanvasNodeData, CanvasNodeKind } from '@/types/canvas'

const props = defineProps<{
  id: string
  type?: string
  data: CanvasNodeData
  selected?: boolean
}>()

type CanvasBridge = {
  selectedNodeId: Ref<string | null>
  onSelect: (nodeId: string) => void
  onDelete: (nodeId: string) => void
  onUpdateData: (nodeId: string, patch: Partial<CanvasNodeData>, persist?: boolean) => void
}

const bridge = inject<CanvasBridge | null>('ffCanvas', null)
const { t } = useI18n()

const nodeKind = computed<CanvasNodeKind>(() =>
  props.type === 'prop' ? 'prop' : 'image',
)
const DEFAULT_SIZE = computed(() => defaultSizeFor(nodeKind.value))

const isActive = computed(
  () => props.selected === true || bridge?.selectedNodeId.value === props.id,
)

/** 只认 Image / Prop 契约字段 */
const config = computed(() =>
  nodeKind.value === 'prop'
    ? propConfigFromData(props.data)
    : imageConfigFromData(props.data),
)
const imageUrl = computed(() => config.value.mediaUrl || config.value.thumbUrl || '')
const hasImage = computed(() => !!imageUrl.value)
const isPanorama = computed(() => isPanoramaMedia(props.data))
const nodeWidth = computed(() => props.data.width ?? DEFAULT_SIZE.value.width)
const nodeHeight = computed(() => props.data.height ?? DEFAULT_SIZE.value.height)
const kindIcon = computed(() => (nodeKind.value === 'prop' ? 'star' : 'imageFrame'))
const kindLabel = computed(() => t(`canvas.kind.${nodeKind.value}`))

/** 底部说明：优先来源功能，其次节点标题 */
const footCaption = computed(() => {
  const action = props.data.sourceAction
  if (action) {
    const key = `canvas.sourceAction.${action}`
    const translated = t(key)
    return translated === key ? action : translated
  }
  if (hasImage.value && config.value.title) return config.value.title
  return ''
})
const showCaption = computed(() => !!footCaption.value)

const fullscreen = ref(false)
const panoramaOpen = ref(false)

function openFullscreen() {
  if (!hasImage.value) return
  if (isPanorama.value) {
    panoramaOpen.value = true
  } else {
    fullscreen.value = true
  }
  document.body.style.overflow = 'hidden'
}

function closeFullscreen() {
  fullscreen.value = false
  panoramaOpen.value = false
  document.body.style.removeProperty('overflow')
}

function onBodyDblClick() {
  if (!hasImage.value) return
  openFullscreen()
}

onBeforeUnmount(() => {
  document.body.style.removeProperty('overflow')
})
</script>

<template>
  <CanvasNodeShell
    :id="id"
    :kind="nodeKind"
    :selected="isActive"
    :width="nodeWidth"
    :height="nodeHeight"
    :min-width="240"
    :min-height="240"
    root-class="ff-image-node"
  >
    <template #header>
      <div class="ff-image-label">
        <NavIcon :name="kindIcon" />
        <span>{{ kindLabel }}</span>
        <span v-if="isPanorama" class="ff-image-pano-tag">{{ t('canvas.panoramaViewer.title') }}</span>
        <span v-if="config.status === 'running'" class="ff-image-status">
          {{ t('canvas.generating') }}
        </span>
        <button
          type="button"
          class="ff-image-delete nodrag nopan"
          :title="t('canvas.deleteNode')"
          @click.stop="bridge?.onDelete(props.id)"
        >
          ×
        </button>
      </div>
    </template>

    <template #body>
      <div
        class="ff-image-body"
        :class="{ 'has-caption': showCaption, panorama: isPanorama }"
        @dblclick.stop="onBodyDblClick"
      >
        <img v-if="hasImage" :src="imageUrl" :alt="config.title || ''" />
        <div v-else class="ff-image-empty" aria-hidden="true">
          <NavIcon :name="kindIcon" />
        </div>
        <button
          v-if="hasImage"
          type="button"
          class="ff-image-corner nodrag nopan"
          :title="t('canvas.imageConsole.utils.expand')"
          @click.stop="openFullscreen"
        >
          <NavIcon name="sendUp" />
        </button>
        <span v-if="isPanorama && hasImage" class="ff-image-pano-hint">
          {{ t('canvas.panoramaViewer.dblclickHint') }}
        </span>
      </div>

      <p v-if="showCaption" class="ff-image-caption">{{ footCaption }}</p>

      <Teleport to="body">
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
        :open="panoramaOpen && hasImage"
        :image-url="imageUrl"
        :title="config.title"
        @close="closeFullscreen"
      />
    </template>
  </CanvasNodeShell>
</template>

<style scoped>
.ff-image-node {
  min-width: 240px;
  min-height: 240px;
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  border: 1px solid #e4e4e7;
  background: #f9f9f9;
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.06);
  color: #3f3f46;
  font-size: 13px;
  overflow: visible;
}
:root[data-theme='dark'] .ff-image-node {
  background: #1e2330;
  border: 1.5px solid #4b5568;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  color: #f4f4f5;
}
.ff-image-node.selected {
  border-color: color-mix(in srgb, var(--nav-active-solid) 55%, #e5e5e5);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--nav-active-solid) 35%, transparent),
    0 8px 24px rgba(15, 23, 42, 0.08);
}
:root[data-theme='dark'] .ff-image-node.selected {
  border-color: #818cf8;
  box-shadow: 0 0 0 1px rgba(129, 140, 248, 0.35), 0 10px 28px rgba(0, 0, 0, 0.5);
}
.ff-image-label {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px 6px;
  font-size: 12px;
  font-weight: 500;
  color: #71717a;
  flex-shrink: 0;
  cursor: grab;
}
.ff-image-label:active {
  cursor: grabbing;
}
:root[data-theme='dark'] .ff-image-label {
  color: #a1a1aa;
}
.ff-image-label :deep(.icon) {
  width: 14px;
  height: 14px;
  display: inline-flex;
  flex-shrink: 0;
}
.ff-image-label :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
.ff-image-pano-tag {
  margin-left: 2px;
  padding: 1px 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--nav-active-solid, #6366f1) 14%, transparent);
  color: var(--nav-active-solid, #6366f1);
  font-size: 10px;
  font-weight: 700;
}
.ff-image-status {
  margin-left: auto;
  font-size: 11px;
  color: #c88a5e;
}
.ff-image-delete {
  margin-left: auto;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #a1a1aa;
  cursor: pointer;
  line-height: 1;
  font-size: 16px;
}
.ff-image-delete:hover {
  background: #f4f4f5;
  color: #18181b;
}
:root[data-theme='dark'] .ff-image-delete:hover {
  background: #2a3140;
  color: #f4f4f5;
}
.ff-image-body {
  position: relative;
  flex: 1;
  min-height: 0;
  margin: 0 10px 10px;
  border-radius: 14px;
  overflow: hidden;
  background: #ececef;
}
.ff-image-body.has-caption {
  margin-bottom: 4px;
}
.ff-image-body.panorama {
  cursor: zoom-in;
}
.ff-image-body img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-image-empty {
  width: 100%;
  height: 100%;
  min-height: 160px;
  display: grid;
  place-items: center;
  color: #a1a1aa;
}
.ff-image-empty :deep(.icon) {
  width: 36px;
  height: 36px;
  opacity: 0.45;
}
.ff-image-corner {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.92);
  color: #27272a;
  display: grid;
  place-items: center;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.18);
}
.ff-image-corner :deep(.icon) {
  width: 15px;
  height: 15px;
}
.ff-image-pano-hint {
  position: absolute;
  left: 8px;
  bottom: 8px;
  max-width: calc(100% - 52px);
  padding: 5px 8px;
  border-radius: 8px;
  background: rgba(15, 18, 26, 0.62);
  color: #fff;
  font-size: 10px;
  line-height: 1.3;
  pointer-events: none;
  backdrop-filter: blur(6px);
}
.ff-image-caption {
  margin: 0 12px 10px;
  font-size: 12px;
  font-weight: 500;
  color: #52525b;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
:root[data-theme='dark'] .ff-image-caption {
  color: #a1a1aa;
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
