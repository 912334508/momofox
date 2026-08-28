<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import CanvasShell from '@/components/canvas/CanvasShell.vue'
import { useCanvasDocument } from '@/composables/useCanvasDocument'
import { projectsService } from '@/api'
import type { CanvasDocScope } from '@/api/services/canvasService'
import type { ProjectTreeNode, WorkflowStageId } from '@/types'
import { ensureEpisodeCanvas, seedEpisodeScriptFromAnalysis } from '@/canvas/projectCanvasAdapter'
import { originBackLocation, readNavOrigin } from '@/utils/navOrigin'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const canvas = useCanvasDocument()

const projectId = computed(() =>
  typeof route.query.projectId === 'string' ? route.query.projectId : '',
)
const episodeId = computed(() =>
  typeof route.query.episodeId === 'string' ? route.query.episodeId : '',
)
const focusNodeId = computed(() =>
  typeof route.query.nodeId === 'string' ? route.query.nodeId : '',
)
const fromStage = computed<WorkflowStageId | null>(() => {
  const f = route.query.from
  if (f === 'script' || f === 'assets' || f === 'storyboard') return f
  return null
})

const isEpisodeCanvas = computed(() => !!projectId.value && !!episodeId.value)

const projectName = ref('')
const episodeName = ref('')
const episodes = ref<ProjectTreeNode[]>([])
const projectMode = ref<'pipeline' | 'canvas' | 'free' | ''>('')

function scopeFromRoute(): CanvasDocScope {
  return {
    mode: 'episode',
    projectId: projectId.value,
    episodeId: episodeId.value,
  }
}

async function loadMeta() {
  if (!projectId.value) return
  try {
    const ws = await projectsService.getWorkspace(projectId.value)
    projectMode.value = ws.project.mode
    projectName.value =
      ws.project.untitled || !ws.project.name.trim()
        ? t('projects.untitledLabel')
        : ws.project.name
    episodes.value = ws.nodes.filter((n) => n.type === 'episode')
    const ep =
      episodes.value.find((n) => n.id === episodeId.value) ??
      episodes.value.find((n) => n.id === ws.activeNodeId) ??
      episodes.value[0]
    episodeName.value = ep?.name?.trim()
      ? ep.name
      : t('projects.untitledEpisode')
  } catch {
    projectName.value = ''
    episodeName.value = ''
    episodes.value = []
  }
}

async function loadDoc() {
  if (isEpisodeCanvas.value) {
    const key = { projectId: projectId.value, episodeId: episodeId.value }
    await seedEpisodeScriptFromAnalysis(key, { title: projectName.value || undefined })
    await ensureEpisodeCanvas(key, { title: projectName.value || undefined })
  }
  await canvas.load(scopeFromRoute())
  await loadMeta()
  await nextTick()
  if (focusNodeId.value) {
    canvas.selectNode(focusNodeId.value)
    requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent('ff-canvas-focus-node', { detail: { nodeId: focusNodeId.value } }),
        )
      }, 50)
    })
  }
}

async function switchEpisode(id: string) {
  if (!id || id === episodeId.value) return
  await canvas.persist({ flush: true })
  await router.replace({
    name: 'canvas',
    query: {
      ...route.query,
      projectId: projectId.value,
      episodeId: id,
    },
  })
}

onMounted(async () => {
  if (!isEpisodeCanvas.value) {
    await router.replace(originBackLocation(readNavOrigin(route.query), 'canvas'))
    return
  }
  await loadDoc()
})

watch(
  () => [projectId.value, episodeId.value, focusNodeId.value, route.fullPath] as const,
  async (next, prev) => {
    if (!isEpisodeCanvas.value) {
      await router.replace(originBackLocation(readNavOrigin(route.query), 'canvas'))
      return
    }
    if (!prev) return
    const [np, ne] = next
    const [pp, pe] = prev
    if (np !== pp || ne !== pe) {
      await loadDoc()
      return
    }
    if (focusNodeId.value && canvas.doc.value) {
      canvas.selectNode(focusNodeId.value)
      window.dispatchEvent(
        new CustomEvent('ff-canvas-focus-node', { detail: { nodeId: focusNodeId.value } }),
      )
    }
  },
)
</script>

<template>
  <div class="ff-canvas-page">
    <div v-if="!isEpisodeCanvas || canvas.loading.value" class="ff-loading">
      {{ t('common.loading') }}
    </div>
    <CanvasShell
      v-else-if="canvas.doc.value"
      :return-project-id="projectId"
      :return-episode-id="episodeId"
      :return-from="fromStage"
      :project-name="projectName"
      :episode-name="episodeName"
      :episodes="episodes"
      :canvas-project-mode="projectMode === 'canvas'"
      :nav-origin="readNavOrigin(route.query)"
      @switch-episode="switchEpisode"
    />
    <div v-else class="ff-loading">{{ t('canvas.emptyHint') }}</div>
  </div>
</template>

<style scoped>
.ff-canvas-page {
  position: relative;
  height: 100vh;
  height: 100dvh;
  background: var(--bg, #f3f4f6);
  color: var(--text);
  overflow: hidden;
}
.ff-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--text2);
}
</style>
