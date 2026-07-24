<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useVueFlow } from '@vue-flow/core'
import NavIcon from '@/components/shared/NavIcon.vue'

const FLOW_ID = 'filmflow-canvas'

const { t } = useI18n()
const router = useRouter()
const { viewport, zoomIn, zoomOut, setViewport, fitView } = useVueFlow(FLOW_ID)

const zoomPercent = computed(() => Math.round((viewport.value?.zoom ?? 1) * 100))

const toolItems = [
  { id: 'fit', icon: 'rotate', titleKey: 'canvas.fitView' },
  { id: 'list', icon: 'listCheck', titleKey: 'canvas.toolList' },
  { id: 'layers', icon: 'layers', titleKey: 'canvas.toolLayers' },
  { id: 'pin', icon: 'pin', titleKey: 'canvas.toolLocate' },
  { id: 'comment', icon: 'comment', titleKey: 'canvas.toolComment' },
] as const

function onZoomIn() {
  zoomIn({ duration: 120 })
}

function onZoomOut() {
  zoomOut({ duration: 120 })
}

function onResetZoom() {
  const vp = viewport.value
  setViewport({ x: vp?.x ?? 0, y: vp?.y ?? 0, zoom: 1 }, { duration: 160 })
}

function onTool(id: string) {
  if (id === 'fit') {
    try {
      fitView({ padding: 0.25, duration: 200 })
    } catch {
      /* store may not be ready */
    }
  }
}

function onCta() {
  router.push('/studio')
}
</script>

<template>
  <div class="ff-bottom">
    <div class="ff-bottom-left">
      <div class="ff-tools">
        <button
          v-for="tool in toolItems"
          :key="tool.id"
          type="button"
          class="ff-tool-btn"
          :title="t(tool.titleKey)"
          @click="onTool(tool.id)"
        >
          <NavIcon :name="tool.icon" />
        </button>
      </div>
      <div class="ff-zoom" role="group" :aria-label="t('canvas.zoomPercent', { n: zoomPercent })">
        <button type="button" class="ff-zoom-btn" :title="t('canvas.zoomOut')" @click="onZoomOut">
          <NavIcon name="minus" />
        </button>
        <button
          type="button"
          class="ff-zoom-label"
          :title="t('canvas.zoomReset')"
          @click="onResetZoom"
        >
          {{ t('canvas.zoomPercent', { n: zoomPercent }) }}
        </button>
        <button type="button" class="ff-zoom-btn" :title="t('canvas.zoomIn')" @click="onZoomIn">
          <NavIcon name="plus" />
        </button>
      </div>
    </div>

    <button type="button" class="ff-cta" @click="onCta">
      <NavIcon name="produce" />
      <span>{{ t('canvas.ctaStoryboard') }}</span>
      <NavIcon name="chevronRight" />
    </button>
  </div>
</template>

<style scoped>
.ff-bottom {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 16px;
  z-index: 25;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  pointer-events: none;
}
.ff-bottom-left {
  display: flex;
  align-items: center;
  gap: 10px;
  pointer-events: auto;
  flex-wrap: wrap;
}
.ff-tools,
.ff-zoom {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 92%, transparent);
  backdrop-filter: blur(14px);
  box-shadow: 0 8px 24px var(--shadow);
}
.ff-tool-btn,
.ff-zoom-btn {
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text2);
  cursor: pointer;
  display: grid;
  place-items: center;
}
.ff-tool-btn:hover,
.ff-zoom-btn:hover {
  background: var(--card);
  color: var(--text);
}
.ff-zoom-label {
  min-width: 52px;
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  padding: 6px 4px;
  border-radius: 8px;
}
.ff-zoom-label:hover {
  background: var(--card);
}
.ff-cta {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  max-width: min(420px, 48vw);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 12px 18px;
  cursor: pointer;
  color: var(--text);
  background: color-mix(in srgb, var(--sidebar-bg) 94%, transparent);
  backdrop-filter: blur(14px);
  box-shadow: 0 10px 28px var(--shadow);
  font-size: 13px;
  text-align: left;
}
.ff-cta:hover {
  background: var(--card);
}
.ff-cta span {
  flex: 1;
  line-height: 1.35;
}
.ff-cta :deep(.icon) {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--text2);
}
</style>
