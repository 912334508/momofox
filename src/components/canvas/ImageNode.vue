<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import CanvasNodeShell from '@/components/canvas/CanvasNodeShell.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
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
const nodeWidth = computed(() => props.data.width ?? DEFAULT_SIZE.value.width)
const nodeHeight = computed(() => props.data.height ?? DEFAULT_SIZE.value.height)
const kindIcon = computed(() => (nodeKind.value === 'prop' ? 'star' : 'imageFrame'))
const kindLabel = computed(() => t(`canvas.kind.${nodeKind.value}`))

const fullscreen = ref(false)

function openFullscreen() {
  if (!hasImage.value) return
  fullscreen.value = true
  document.body.style.overflow = 'hidden'
}

function closeFullscreen() {
  fullscreen.value = false
  document.body.style.removeProperty('overflow')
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
        :class="{ 'has-caption': hasImage && config.title }"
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
      </div>

      <p v-if="hasImage && config.title" class="ff-image-caption">{{ config.title }}</p>

      <Teleport to="body">
        <div
          v-if="fullscreen && hasImage"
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
}
.ff-image-label :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}
.ff-image-status {
  margin-left: 4px;
  color: #c88a5e;
  font-size: 11px;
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
  opacity: 0;
  line-height: 1;
  font-size: 16px;
  padding: 0;
}
.ff-image-node:hover .ff-image-delete,
.ff-image-node.selected .ff-image-delete {
  opacity: 1;
}
.ff-image-delete:hover {
  background: rgba(239, 68, 68, 0.12);
  color: #ef4444;
}
.ff-image-body {
  position: relative;
  margin: 0 12px 12px;
  flex: 1;
  min-height: 0;
  border-radius: 14px;
  overflow: hidden;
  background: #ededed;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
}
.ff-image-body:active {
  cursor: grabbing;
}
.ff-image-body.has-caption {
  margin-bottom: 0;
}
:root[data-theme='dark'] .ff-image-body {
  background: #2a3140;
}
.ff-image-body img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  content-visibility: auto;
}
.ff-image-empty {
  color: #c4c4c8;
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
}
:root[data-theme='dark'] .ff-image-empty {
  color: #6b7280;
}
.ff-image-empty :deep(.icon) {
  width: 40px;
  height: 40px;
  display: inline-flex;
}
.ff-image-empty :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
}
.ff-image-corner {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1px solid #e4e4e7;
  background: #ffffff;
  color: #18181b;
  display: grid;
  place-items: center;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s;
}
.ff-image-node:hover .ff-image-corner,
.ff-image-node.selected .ff-image-corner {
  opacity: 1;
}
:root[data-theme='dark'] .ff-image-corner {
  border-color: #4b5568;
  background: #2a3140;
  color: #f4f4f5;
}
.ff-image-corner :deep(.icon) {
  width: 14px;
  height: 14px;
  display: inline-flex;
}
.ff-image-corner :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}
.ff-image-caption {
  margin: 6px 12px 10px;
  font-size: 11px;
  color: #a1a1aa;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex-shrink: 0;
  pointer-events: none;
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
