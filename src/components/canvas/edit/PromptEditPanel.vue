<script setup lang="ts">
/** 通用提示编辑栏（视频 / 音频等）— 自包含，经 ffCanvas 写回 */
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import EditBarShell from '@/components/canvas/edit/EditBarShell.vue'
import { getNodeDefinition } from '@/canvas/registry'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import type { CanvasFlowNode, CanvasNodeKind } from '@/types/canvas'

const props = defineProps<{
  node: CanvasFlowNode
}>()

const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()
const kind = computed(() => props.node.type as CanvasNodeKind)
const models = computed(() => getNodeDefinition(kind.value)?.models ?? [])
const generating = computed(() => props.node.data.status === 'running')

const frameHint = computed(() =>
  kind.value === 'video' ? t('canvas.frameHint') : '',
)

const costHint = computed(() => {
  if (kind.value === 'video') return '30'
  if (kind.value === 'audio') return '10'
  return '1'
})

function updatePrompt(value: string) {
  bridge?.onUpdateData(props.node.id, { prompt: value })
}

function updateModel(value: string) {
  bridge?.onUpdateData(props.node.id, { model: value }, true)
}

function onGenerate() {
  void bridge?.onGenerate()
}
</script>

<template>
  <EditBarShell
    :node-id="node.id"
    :kind="kind"
    :enabled="true"
    :hide-when-masks="['.ff-text-fs-mask', '.ff-image-fs-mask']"
  >
    <template #default="{ promptHeight }">
      <div class="ff-edit-body">
        <p v-if="frameHint" class="ff-frame-hint">{{ frameHint }}</p>
        <textarea
          :value="node.data.prompt"
          rows="2"
          :placeholder="t('canvas.promptPlaceholder')"
          autocomplete="off"
          :style="{ height: `${promptHeight}px` }"
          @mousedown.stop
          @input="updatePrompt(($event.target as HTMLTextAreaElement).value)"
        />
      </div>
      <div class="ff-edit-foot">
        <select
          :value="node.data.model"
          @change="updateModel(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="m in models" :key="m.id" :value="m.id">{{ m.label }}</option>
        </select>
        <span v-if="kind === 'video'" class="ff-meta">
          {{ node.data.ratio }} · {{ node.data.duration }}s
        </span>
        <span class="ff-action-credit">
          <i class="ff-action-credit-gem" aria-hidden="true" />
          {{ costHint }}
        </span>
        <button
          type="button"
          class="ff-action-send"
          :disabled="generating"
          :title="generating ? t('canvas.generating') : t('canvas.generate')"
          @click="onGenerate"
        >
          <NavIcon name="sendUp" />
        </button>
      </div>
    </template>
  </EditBarShell>
</template>

<style scoped>
.ff-edit-body textarea {
  display: block;
  width: 100%;
  box-sizing: border-box;
  resize: none;
  min-height: 56px;
  max-height: 360px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  line-height: 1.5;
  overflow-y: auto;
}
.ff-frame-hint {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--text3);
}
.ff-edit-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.ff-edit-foot select {
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text);
  padding: 6px 8px;
  font-size: 12px;
}
.ff-meta {
  font-size: 12px;
  color: var(--text2);
}
.ff-edit-foot .ff-action-credit {
  margin-left: auto;
}
</style>
