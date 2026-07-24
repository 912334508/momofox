<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { getAddPanelItems } from '@/canvas/registry'
import type { CanvasNodeKind } from '@/types/canvas'

defineProps<{ open: boolean }>()
const emit = defineEmits<{
  close: []
  add: [kind: CanvasNodeKind]
}>()

const { t } = useI18n()
const items = getAddPanelItems()
</script>

<template>
  <div v-if="open" class="ff-add-panel">
    <div class="ff-add-head">
      <h4>{{ t('canvas.addNode') }}</h4>
      <button type="button" class="ff-icon-btn" @click="emit('close')">×</button>
    </div>
    <p class="ff-sec">{{ t('canvas.mainNodes') }}</p>
    <button
      v-for="item in items"
      :key="item.kind"
      type="button"
      class="ff-add-item"
      @click="emit('add', item.kind)"
    >
      <strong>{{ t(`canvas.kind.${item.kind}`) }}</strong>
      <span>{{ t(`canvas.kindDesc.${item.kind}`) }}</span>
    </button>
  </div>
</template>

<style scoped>
.ff-add-panel {
  position: absolute;
  left: 72px;
  top: 50%;
  transform: translateY(-50%);
  width: 280px;
  max-height: min(70vh, 560px);
  overflow: auto;
  z-index: 28;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 94%, transparent);
  backdrop-filter: blur(16px);
  box-shadow: 0 16px 40px var(--shadow);
  padding: 12px;
}
.ff-add-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.ff-add-head h4 {
  margin: 0;
  font-size: 14px;
}
.ff-icon-btn {
  border: none;
  background: transparent;
  color: var(--text2);
  font-size: 20px;
  cursor: pointer;
}
.ff-sec {
  margin: 8px 4px;
  font-size: 11px;
  color: var(--text3);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.ff-add-item {
  width: 100%;
  text-align: left;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  border-radius: 10px;
  padding: 10px 12px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ff-add-item:hover {
  background: var(--card);
  border-color: var(--border);
}
.ff-add-item strong {
  font-size: 13px;
}
.ff-add-item span {
  font-size: 12px;
  color: var(--text2);
}
</style>
