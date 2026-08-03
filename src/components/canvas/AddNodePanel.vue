<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { getAddPanelItems } from '@/canvas/registry'
import type { CanvasNodeKind } from '@/types/canvas'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{
  close: []
  add: [kind: CanvasNodeKind]
}>()

const { t } = useI18n()
const items = getAddPanelItems()
const panelRef = ref<HTMLElement | null>(null)
let outsideClickTimer: number | undefined

function onDocumentClick(event: MouseEvent) {
  const target = event.target
  if (target instanceof Node && !panelRef.value?.contains(target)) {
    emit('close')
  }
}

watch(
  () => props.open,
  (open) => {
    window.clearTimeout(outsideClickTimer)
    document.removeEventListener('click', onDocumentClick)
    if (open) {
      outsideClickTimer = window.setTimeout(() => {
        if (props.open) document.addEventListener('click', onDocumentClick)
      }, 0)
    }
  },
  { immediate: true },
)

onUnmounted(() => {
  window.clearTimeout(outsideClickTimer)
  document.removeEventListener('click', onDocumentClick)
})
</script>

<template>
  <div v-if="open" ref="panelRef" class="ff-add-panel">
    <div class="ff-add-head">
      <h4>{{ t('canvas.addNode') }}</h4>
      <button type="button" class="ff-icon-btn" @click="emit('close')">×</button>
    </div>
    <p class="ff-sec">{{ t('canvas.mainNodes') }}</p>
    <div class="ff-add-list">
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
  </div>
</template>

<style scoped>
.ff-add-panel {
  position: absolute;
  /* 左侧工具栏右缘约 82px，与节点列表保持 10px 间距 */
  left: 92px;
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
  margin-bottom: 6px;
  padding: 0 10px;
}
.ff-add-head h4 {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
  color: var(--text);
}
.ff-icon-btn {
  border: none;
  background: transparent;
  color: var(--text2);
  font-size: 22px;
  cursor: pointer;
  line-height: 1;
  padding: 0 2px;
}
.ff-sec {
  margin: 12px 10px 8px;
  font-size: 12px;
  color: var(--text3);
  letter-spacing: 0.02em;
}
.ff-add-list {
  display: flex;
  flex-direction: column;
  gap: 0;
}
.ff-add-item {
  width: 100%;
  box-sizing: border-box;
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
  background: color-mix(in srgb, var(--card) 92%, transparent);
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
