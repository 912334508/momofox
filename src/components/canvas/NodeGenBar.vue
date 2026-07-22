<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CanvasFlowNode } from '@/types/canvas'
import { CANVAS_DEFAULT_MODELS } from '@/types/canvas'

const props = defineProps<{
  node: CanvasFlowNode | null
  generating?: boolean
}>()

const emit = defineEmits<{
  updatePrompt: [value: string]
  updateModel: [value: string]
  updateBody: [value: string]
  generate: []
}>()

const { t } = useI18n()

const models = computed(() =>
  props.node ? CANVAS_DEFAULT_MODELS[props.node.type] : [],
)

const frameHint = computed(() => {
  if (props.node?.type !== 'video') return ''
  return t('canvas.frameHint')
})

const costHint = computed(() => {
  if (!props.node) return ''
  if (props.node.type === 'video') return '30'
  if (props.node.type === 'image') return '4'
  if (props.node.type === 'audio') return '10'
  return '1'
})
</script>

<template>
  <div v-if="node" class="ff-gen-bar">
    <div v-if="node.type === 'text'" class="ff-gen-body">
      <textarea
        :value="node.data.bodyText"
        rows="3"
        :placeholder="t('canvas.promptPlaceholder')"
        @input="emit('updateBody', ($event.target as HTMLTextAreaElement).value)"
      />
    </div>
    <div v-else class="ff-gen-body">
      <p v-if="frameHint" class="ff-frame-hint">{{ frameHint }}</p>
      <textarea
        :value="node.data.prompt"
        rows="2"
        :placeholder="t('canvas.promptPlaceholder')"
        @input="emit('updatePrompt', ($event.target as HTMLTextAreaElement).value)"
      />
    </div>
    <div class="ff-gen-foot">
      <select
        :value="node.data.model"
        @change="emit('updateModel', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="m in models" :key="m.id" :value="m.id">{{ m.label }}</option>
      </select>
      <span v-if="node.type === 'video'" class="ff-meta">
        {{ node.data.ratio }} · {{ node.data.duration }}s
      </span>
      <span v-else-if="node.type === 'image'" class="ff-meta">{{ node.data.ratio }}</span>
      <span class="ff-cost">{{ costHint }}</span>
      <button
        type="button"
        class="ff-gen-btn"
        :disabled="generating || node.data.status === 'running'"
        @click="emit('generate')"
      >
        {{ node.data.status === 'running' ? t('canvas.generating') : t('canvas.generate') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.ff-gen-bar {
  position: absolute;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  width: min(640px, calc(100% - 48px));
  z-index: 20;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 94%, black);
  backdrop-filter: blur(18px);
  box-shadow: 0 18px 48px var(--shadow);
  padding: 12px 14px;
}
.ff-gen-body textarea {
  width: 100%;
  resize: vertical;
  min-height: 56px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  line-height: 1.5;
}
.ff-frame-hint {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--text3);
}
.ff-gen-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.ff-gen-foot select {
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text);
  padding: 6px 8px;
  font-size: 12px;
}
.ff-meta,
.ff-cost {
  font-size: 12px;
  color: var(--text2);
}
.ff-cost {
  margin-left: auto;
}
.ff-gen-btn {
  border: none;
  border-radius: 999px;
  padding: 8px 16px;
  cursor: pointer;
  color: #fff;
  background: var(--nav-item-active);
  box-shadow: 0 6px 16px var(--nav-item-shadow);
  font-size: 13px;
}
.ff-gen-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
