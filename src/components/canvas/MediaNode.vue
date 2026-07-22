<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { Handle, Position } from '@vue-flow/core'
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
}

const bridge = inject<CanvasBridge | null>('ffCanvas', null)

const { t } = useI18n()

const kind = computed(() => (props.type || 'image') as CanvasNodeKind)
const data = computed(() => props.data)

const placeholderLabel = computed(() => {
  const map: Record<CanvasNodeKind, string> = {
    text: t('canvas.placeholderText'),
    image: t('canvas.placeholderImage'),
    video: t('canvas.placeholderVideo'),
    audio: t('canvas.placeholderAudio'),
  }
  return map[kind.value]
})
</script>

<template>
  <div
    class="ff-media-node"
    :class="[`kind-${kind}`, { selected: props.selected }]"
    @click.stop="bridge?.onSelect(props.id)"
  >
    <Handle id="ref" class="ff-handle" type="target" :position="Position.Left" :style="{ top: '42%' }" />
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
      class="ff-expand left"
      :title="t('canvas.expandLeft')"
      @click.stop="bridge?.onExpand(props.id, 'left')"
    >
      +
    </button>

    <div class="ff-node-head">
      <span class="ff-kind">{{ t(`canvas.kind.${kind}`) }}</span>
      <span v-if="data.status === 'running'" class="ff-status">{{ t('canvas.generating') }}</span>
    </div>

    <div class="ff-node-body">
      <template v-if="kind === 'text'">
        <p class="ff-text-preview">
          {{ data.bodyText || t('canvas.doubleClickEdit') }}
        </p>
      </template>
      <template v-else-if="kind === 'image'">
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
      <template v-else>
        <div class="ff-empty ff-empty-audio">♪</div>
      </template>
    </div>

    <button
      type="button"
      class="ff-expand right"
      :title="t('canvas.expandRight')"
      @click.stop="bridge?.onExpand(props.id, 'right')"
    >
      +
    </button>

    <Handle id="out" class="ff-handle" type="source" :position="Position.Right" />
  </div>
</template>

<style scoped>
.ff-media-node {
  position: relative;
  width: 260px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--bg) 88%, #1a1f2e);
  box-shadow: 0 8px 28px var(--shadow);
  color: var(--text);
  font-size: 13px;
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
}
.ff-kind {
  opacity: 0.72;
  font-size: 12px;
}
.ff-status {
  font-size: 11px;
  color: var(--accent);
}
.ff-node-body {
  margin: 0 10px 12px;
  min-height: 140px;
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
  height: 160px;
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
  width: 10px !important;
  height: 10px !important;
  background: var(--nav-active-solid) !important;
  border: 2px solid var(--bg) !important;
}
.ff-handle-frame {
  background: #38bdf8 !important;
}
</style>
