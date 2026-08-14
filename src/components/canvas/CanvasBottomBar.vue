<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useVueFlow } from '@vue-flow/core'
import NavIcon from '@/components/shared/NavIcon.vue'
import { useCanvasDocument } from '@/composables/useCanvasDocument'
import { useCanvasMinimap } from '@/canvas/useCanvasMinimap'
import type { NavOrigin } from '@/utils/navOrigin'
import { mergeOrigin, originBackLocation } from '@/utils/navOrigin'

const FLOW_ID = 'filmflow-canvas'

const props = defineProps<{
  projectId?: string
  episodeId?: string
  /** 画布模式项目：底部 CTA 回到来源页（首页或项目库） */
  canvasProjectMode?: boolean
  navOrigin?: NavOrigin
}>()

const { t } = useI18n()
const router = useRouter()
const canvas = useCanvasDocument()
const { minimapOpen, toggleMinimap } = useCanvasMinimap()
const { viewport, zoomIn, zoomOut, setViewport, fitView } = useVueFlow(FLOW_ID)

const zoomPercent = computed(() => Math.round((viewport.value?.zoom ?? 0.5) * 100))

const DEFAULT_ZOOM = 0.5

const resolvedProjectId = computed(() => {
  if (props.projectId) return props.projectId
  const scope = canvas.docScope.value
  return scope.mode === 'episode' ? scope.projectId : ''
})

const resolvedEpisodeId = computed(() => {
  if (props.episodeId) return props.episodeId
  const scope = canvas.docScope.value
  return scope.mode === 'episode' ? scope.episodeId : ''
})

const toolItems = [
  { id: 'fit', icon: 'rotate', titleKey: 'canvas.fitView' },
  { id: 'layout', icon: 'layout', titleKey: 'canvas.toolLayout' },
  { id: 'pin', icon: 'pin', titleKey: 'canvas.toolLocate' },
] as const

function onZoomIn() {
  zoomIn({ duration: 120 })
}

function onZoomOut() {
  zoomOut({ duration: 120 })
}

function onResetZoom() {
  const vp = viewport.value
  setViewport({ x: vp?.x ?? 0, y: vp?.y ?? 0, zoom: DEFAULT_ZOOM }, { duration: 160 })
}

async function onTool(id: string) {
  if (id === 'fit') {
    try {
      fitView({ padding: 0.25, duration: 200 })
    } catch {
      /* store may not be ready */
    }
    return
  }
  if (id === 'layout') {
    const changed = canvas.applyAutoLayout('LR')
    if (!changed) return
    await canvas.persist({ flush: true })
    await nextTick()
    try {
      fitView({ padding: 0.28, duration: 280 })
    } catch {
      /* ignore */
    }
    return
  }
  if (id === 'pin') {
    toggleMinimap()
  }
}

async function onCta() {
  await canvas.persist({ flush: true })
  const projectId = resolvedProjectId.value
  if (props.canvasProjectMode || !projectId) {
    await router.push(originBackLocation(props.navOrigin ?? 'studio', 'canvas'))
    return
  }
  const episodeId = resolvedEpisodeId.value
  await router.push({
    name: 'project-workspace',
    params: { id: projectId },
    query: mergeOrigin(
      {
        ...(episodeId ? { episodeId } : {}),
        stage: 'storyboard',
      },
      props.navOrigin ?? 'studio',
    ),
  })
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
          :class="{ active: tool.id === 'pin' && minimapOpen }"
          :title="t(tool.titleKey)"
          :aria-pressed="tool.id === 'pin' ? minimapOpen : undefined"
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
  z-index: 10000;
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
  z-index: 1;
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
.ff-tool-btn.active {
  background: var(--card);
  color: var(--nav-active-solid, #6366f1);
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
  position: relative;
  z-index: 10001;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  max-width: none;
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 12px 18px;
  cursor: pointer;
  color: var(--text);
  background: color-mix(in srgb, var(--sidebar-bg) 96%, transparent);
  backdrop-filter: blur(14px);
  box-shadow: 0 10px 28px var(--shadow);
  font-size: 13px;
  text-align: left;
  white-space: nowrap;
}
.ff-cta:hover {
  background: var(--card);
}
.ff-cta span {
  flex: 0 1 auto;
  line-height: 1.2;
  white-space: nowrap;
}
.ff-cta :deep(.icon) {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--text2);
}
</style>
