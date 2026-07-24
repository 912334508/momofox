<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { Handle, Position } from '@vue-flow/core'
import NodeResizeHandle from '@/components/canvas/NodeResizeHandle.vue'
import type { CanvasNodeData, CanvasNodeKind } from '@/types/canvas'

const props = defineProps<{
  id: string
  type?: string
  data: CanvasNodeData
  selected?: boolean
}>()

type CanvasBridge = {
  onExpand: (nodeId: string, side: 'left' | 'right') => void
  onSelect: (nodeId: string) => void
  onDelete: (nodeId: string) => void
  onUpdateData: (nodeId: string, patch: Partial<CanvasNodeData>, persist?: boolean) => void
}

const bridge = inject<CanvasBridge | null>('ffCanvas', null)

const { t } = useI18n()

const DEFAULT_MEDIA_W = 260
const DEFAULT_MEDIA_H = 220

const kind = computed(() => (props.type || 'image') as CanvasNodeKind)
const data = computed(() => props.data)

const nodeWidth = computed(() => props.data.width ?? DEFAULT_MEDIA_W)
const nodeHeight = computed(() => props.data.height ?? DEFAULT_MEDIA_H)

const nodeBoxStyle = computed(() => ({
  width: `${nodeWidth.value}px`,
  height: `${nodeHeight.value}px`,
}))

function onResize(size: { width: number; height: number }) {
  bridge?.onUpdateData(props.id, size, false)
}

function onResizeEnd(size: { width: number; height: number }) {
  bridge?.onUpdateData(props.id, size, true)
}

function onExpandSide(side: 'left' | 'right') {
  bridge?.onExpand(props.id, side)
}

const placeholderLabel = computed(() => {
  const key = `canvas.placeholder.${kind.value}`
  const translated = t(key)
  return translated === key ? t('canvas.placeholderImage') : translated
})

const isPlaceholderKind = computed(() =>
  kind.value === 'character' || kind.value === 'scene' || kind.value === 'director3d',
)
</script>

<template>
  <div
    class="ff-media-node"
    :class="[`kind-${kind}`, { selected: props.selected }]"
    :style="nodeBoxStyle"
    @click.stop="bridge?.onSelect(props.id)"
  >
    <Handle
      id="ref"
      class="ff-handle ff-handle-anchor"
      type="target"
      :position="Position.Left"
      :style="kind === 'video' ? { top: '42%' } : undefined"
    />
    <Handle
      v-if="kind === 'video'"
      id="firstFrame"
      class="ff-handle ff-handle-frame"
      type="target"
      :position="Position.Left"
      :style="{ top: '62%' }"
    />
    <Handle
      v-if="kind === 'video'"
      id="lastFrame"
      class="ff-handle ff-handle-frame"
      type="target"
      :position="Position.Left"
      :style="{ top: '78%' }"
    />

    <button
      type="button"
      class="ff-expand left nodrag nopan"
      :title="t('canvas.expandLeft')"
      @pointerdown.stop
      @mousedown.stop
      @click.stop="onExpandSide('left')"
    >
      +
    </button>

    <div class="ff-node-head">
      <span class="ff-kind">{{ t(`canvas.kind.${kind}`) }}</span>
      <span v-if="data.status === 'running'" class="ff-status">{{ t('canvas.generating') }}</span>
      <button
        type="button"
        class="ff-delete"
        :title="t('canvas.deleteNode')"
        @click.stop="bridge?.onDelete(props.id)"
      >
        ×
      </button>
    </div>

    <div class="ff-node-body">
      <template v-if="kind === 'image'">
        <img v-if="data.thumbUrl || data.mediaUrl" :src="data.thumbUrl || data.mediaUrl" alt="" />
        <div v-else class="ff-empty">{{ placeholderLabel }}</div>
      </template>
      <template v-else-if="kind === 'video'">
        <video
          v-if="data.mediaUrl"
          :src="data.mediaUrl"
          :poster="data.thumbUrl"
          muted
          playsinline
          controls
        />
        <div v-else class="ff-empty ff-empty-video">▶</div>
      </template>
      <template v-else-if="kind === 'audio'">
        <div class="ff-empty ff-empty-audio">♪</div>
      </template>
      <template v-else-if="isPlaceholderKind">
        <div class="ff-empty">{{ placeholderLabel }}</div>
      </template>
      <template v-else>
        <div class="ff-empty">{{ placeholderLabel }}</div>
      </template>
    </div>

    <button
      type="button"
      class="ff-expand right nodrag nopan"
      :title="t('canvas.expandRight')"
      @pointerdown.stop
      @mousedown.stop
      @click.stop="onExpandSide('right')"
    >
      +
    </button>

    <NodeResizeHandle
      :width="nodeWidth"
      :height="nodeHeight"
      :min-width="180"
      :min-height="140"
      @resize="onResize"
      @resize-end="onResizeEnd"
    />

    <Handle id="out" class="ff-handle ff-handle-anchor" type="source" :position="Position.Right" />
  </div>
</template>

<style scoped>
.ff-media-node {
  position: relative;
  width: 260px;
  height: 220px;
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--bg) 88%, #1a1f2e);
  box-shadow: 0 8px 28px var(--shadow);
  color: var(--text);
  font-size: 13px;
}
.ff-media-node:hover :deep(.ff-node-resize),
.ff-media-node.selected :deep(.ff-node-resize) {
  opacity: 1;
}
.ff-media-node.selected {
  border-color: color-mix(in srgb, var(--nav-active-solid) 70%, white);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--nav-active-solid) 45%, transparent),
    0 10px 32px var(--shadow);
}
.ff-node-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px 4px;
  gap: 8px;
  flex-shrink: 0;
}
.ff-kind {
  opacity: 0.72;
  font-size: 12px;
  margin-right: auto;
}
.ff-status {
  font-size: 11px;
  color: var(--accent);
}
.ff-delete {
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text3);
  cursor: pointer;
  line-height: 1;
  font-size: 16px;
  padding: 0;
  opacity: 0;
  transition: opacity 0.15s, background 0.15s, color 0.15s;
}
.ff-media-node:hover .ff-delete,
.ff-media-node.selected .ff-delete {
  opacity: 1;
}
.ff-delete:hover {
  background: rgba(239, 68, 68, 0.18);
  color: #f87171;
}
.ff-node-body {
  margin: 0 10px 12px;
  flex: 1;
  min-height: 0;
  border-radius: 10px;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.28);
  display: flex;
  align-items: center;
  justify-content: center;
}
.ff-node-body img,
.ff-node-body video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-text-preview {
  margin: 0;
  padding: 14px;
  line-height: 1.55;
  white-space: pre-wrap;
  max-height: 160px;
  overflow: auto;
  width: 100%;
  color: var(--text2);
}
.ff-empty {
  color: var(--text3);
  font-size: 12px;
}
.ff-empty-video,
.ff-empty-audio {
  font-size: 28px;
  opacity: 0.55;
}
.ff-expand {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  cursor: pointer;
  z-index: 3;
  line-height: 1;
  padding: 0;
  opacity: 0;
  transition: opacity 0.15s;
}
.ff-media-node:hover .ff-expand,
.ff-media-node.selected .ff-expand {
  opacity: 1;
}
.ff-expand.left {
  left: -28px;
}
.ff-expand.right {
  right: -28px;
}
.ff-handle {
  width: 1px !important;
  height: 1px !important;
  min-width: 1px !important;
  min-height: 1px !important;
  background: transparent !important;
  border: none !important;
}
.ff-handle-frame {
  background: transparent !important;
  border: none !important;
}
.ff-handle-frame::before {
  content: '';
  position: absolute;
  inset: -16px;
  border-radius: 999px;
}
</style>
