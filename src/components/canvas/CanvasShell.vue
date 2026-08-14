<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import CanvasTopBar from '@/components/canvas/CanvasTopBar.vue'
import CanvasLeftRail from '@/components/canvas/CanvasLeftRail.vue'
import CanvasBottomBar from '@/components/canvas/CanvasBottomBar.vue'
import CanvasBoard from '@/components/canvas/CanvasBoard.vue'
import { useCanvasDocument } from '@/composables/useCanvasDocument'
import type { NavOrigin } from '@/utils/navOrigin'
import type { ProjectTreeNode, WorkflowStageId } from '@/types'

defineProps<{
  returnProjectId?: string
  returnEpisodeId?: string
  returnFrom?: WorkflowStageId | null
  projectName?: string
  episodeName?: string
  episodes?: ProjectTreeNode[]
  canvasProjectMode?: boolean
  navOrigin?: NavOrigin
}>()

const emit = defineEmits<{
  switchEpisode: [id: string]
}>()

const canvas = useCanvasDocument()

function onAddToggle() {
  canvas.addPanelOpen.value = !canvas.addPanelOpen.value
}

function onAssets() {
  /* stub: 资产文件夹面板 */
}

function onHelp() {
  /* stub: 帮助中心 */
}

function preventPageWheelZoom(event: WheelEvent) {
  if (event.ctrlKey || event.metaKey) event.preventDefault()
}

function preventPageKeyboardZoom(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey)) return
  if (['+', '=', '-', '_', '0'].includes(event.key)) event.preventDefault()
}

onMounted(() => {
  window.addEventListener('wheel', preventPageWheelZoom, { passive: false, capture: true })
  window.addEventListener('keydown', preventPageKeyboardZoom)
})

onUnmounted(() => {
  window.removeEventListener('wheel', preventPageWheelZoom, true)
  window.removeEventListener('keydown', preventPageKeyboardZoom)
})
</script>

<template>
  <div class="ff-shell">
    <CanvasBoard />
    <CanvasTopBar
      :return-project-id="returnProjectId"
      :return-episode-id="returnEpisodeId"
      :return-from="returnFrom"
      :project-name="projectName"
      :episode-name="episodeName"
      :episodes="episodes"
      :canvas-project-mode="canvasProjectMode"
      :nav-origin="navOrigin"
      @switch-episode="emit('switchEpisode', $event)"
    />
    <CanvasLeftRail @add="onAddToggle" @assets="onAssets" @help="onHelp" />
    <CanvasBottomBar
      :project-id="returnProjectId"
      :episode-id="returnEpisodeId"
      :canvas-project-mode="canvasProjectMode"
      :nav-origin="navOrigin"
    />
  </div>
</template>

<style scoped>
.ff-shell {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.ff-shell :deep(.icon) {
  display: inline-flex;
  width: 18px;
  height: 18px;
  line-height: 0;
}
.ff-shell :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
