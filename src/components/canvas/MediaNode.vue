<script setup lang="ts">
import { computed, inject, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Handle, Position } from '@vue-flow/core'
import CanvasNodeShell from '@/components/canvas/CanvasNodeShell.vue'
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
      <div class="ff-node-body">
        <template v-if="kind === 'video'">
          <video
            v-if="data.mediaUrl"
            :src="data.mediaUrl"
            :poster="data.thumbUrl"
            muted
            playsinline
            :controls="isActive"
            preload="metadata"
          />
          <div v-else class="ff-empty ff-empty-video">▶</div>
        </template>
        <template v-else-if="kind === 'audio'">
          <div class="ff-empty ff-empty-audio">♪</div>
        </template>
        <template v-else-if="isPlaceholderKind">
          <img
            v-if="data.mediaUrl || data.thumbUrl"
            :src="data.mediaUrl || data.thumbUrl"
            :alt="data.title || ''"
          />
          <div v-else class="ff-empty">{{ placeholderLabel }}</div>
        </template>
        <template v-else>
          <div class="ff-empty">{{ placeholderLabel }}</div>
        </template>
      </div>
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
  font-size: 13px;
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
  font-size: 12px;
  margin-right: auto;
}
:root[data-theme='dark'] .ff-kind {
  color: #a1a1aa;
}
.ff-status {
  font-size: 11px;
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
  background: rgba(239, 68, 68, 0.12);
  color: #ef4444;
}
.ff-node-body {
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
.ff-node-body:active {
  cursor: grabbing;
}
:root[data-theme='dark'] .ff-node-body {
  background: #2a3140;
}
.ff-node-body img,
.ff-node-body video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-empty {
  color: #a1a1aa;
  font-size: 12px;
}
:root[data-theme='dark'] .ff-empty {
  color: #9ca3af;
}
.ff-empty-video,
.ff-empty-audio {
  font-size: 28px;
  color: #b4b4b8;
  opacity: 1;
}
:root[data-theme='dark'] .ff-empty-video,
:root[data-theme='dark'] .ff-empty-audio {
  color: #9ca3af;
  opacity: 1;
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
