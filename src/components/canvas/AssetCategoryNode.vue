<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import CanvasNodeShell from '@/components/canvas/CanvasNodeShell.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import { defaultSizeFor, type CanvasNodeData } from '@/types/canvas'

const props = defineProps<{
  id: string
  data: CanvasNodeData
  selected?: boolean
}>()

const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()
const definition = computed(() => props.data.assetCategory)
const size = defaultSizeFor('assetCategory')
</script>

<template>
  <CanvasNodeShell
    :id="id"
    kind="assetCategory"
    :node-data="data"
    :selected="selected"
    :width="data.width ?? size.width"
    :height="data.height ?? size.height"
    :resizable="false"
    root-class="ff-asset-category"
  >
    <template #header>
      <header class="ac-head">
        <span class="ac-type">{{ t('canvas.kind.assetCategory') }}</span>
        <button
          type="button"
          class="ac-delete nodrag nopan"
          :title="t('canvas.deleteNode')"
          @click.stop="bridge?.onDelete(id)"
        >
          ×
        </button>
      </header>
    </template>
    <template #body>
      <div class="ac-body">
        <span class="ac-icon" aria-hidden="true">
          <NavIcon :name="definition?.icon || 'layers'" />
        </span>
        <strong>{{ definition?.label || data.title }}</strong>
      </div>
    </template>
  </CanvasNodeShell>
</template>

<style scoped>
.ff-asset-category {
  font-size: var(--ff-node-font-size);
  display: flex;
  flex-direction: column;
  overflow: visible;
  border: 1px solid color-mix(in srgb, var(--text) 16%, transparent);
  border-radius: 16px;
  background: var(--card, #fff);
  color: var(--text);
  box-shadow: 0 7px 22px rgba(15, 23, 42, 0.08);
}
.ff-asset-category.selected {
  border-color: var(--nav-active-solid, #6366f1);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--nav-active-solid) 18%, transparent);
}
.ff-asset-category :deep(.ff-handle-plus-face) {
  opacity: 1 !important;
}
.ac-head {
  display: flex;
  align-items: center;
  padding: 8px 10px 4px 12px;
  cursor: grab;
}
.ac-type {
  margin-right: auto;
  color: var(--text3);
  font-size: 0.85em;
}
.ac-delete {
  border: 0;
  background: transparent;
  color: var(--text3);
  cursor: pointer;
  font-size: 1.15em;
}
.ac-body {
  flex: 1;
  display: grid;
  grid-template-columns: 36px 1fr;
  align-items: center;
  gap: 8px 10px;
  padding: 8px 14px 14px;
}
.ac-icon {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border-radius: 11px;
  color: #fff;
  background: var(--nav-active-solid, #6366f1);
}
.ac-icon :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ac-icon :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
}
.ac-body strong {
  font-size: 1em;
}
</style>
