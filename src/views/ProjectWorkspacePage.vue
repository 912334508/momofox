<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { projectsService } from '@/api'
import type { ProjectTreeNode, ProjectWorkspace, WorkflowStageId } from '@/types'
import { useTheme } from '@/composables/useTheme'
import NavIcon from '@/components/shared/NavIcon.vue'
import EpisodeSwitcher from '@/components/workspace/EpisodeSwitcher.vue'
import WorkflowNav from '@/components/workspace/WorkflowNav.vue'
import WorkflowStageHost from '@/components/workspace/WorkflowStageHost.vue'

/** 项目制作工作台 — 剧集目录 + 三段工作流 */
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { themeIconKey, toggleTheme } = useTheme()

const loading = ref(true)
const error = ref('')
const workspace = ref<ProjectWorkspace | null>(null)
const nodes = ref<ProjectTreeNode[]>([])
const activeNodeId = ref<string | null>(null)
const activeStage = ref<WorkflowStageId>('script')

const projectId = computed(() => String(route.params.id || ''))

const activeEpisode = computed(
  () => nodes.value.find((n) => n.id === activeNodeId.value && n.type === 'episode') ?? null,
)

const projectDisplayName = computed(() => {
  const p = workspace.value?.project
  if (!p) return ''
  if (p.untitled || !p.name.trim()) return t('projects.untitledLabel')
  return p.name
})

const episodeCount = computed(
  () => nodes.value.filter((n) => n.type === 'episode').length,
)

async function persistWorkspace() {
  if (!projectId.value) return
  await projectsService.saveWorkspaceState(projectId.value, {
    nodes: nodes.value,
    activeNodeId: activeNodeId.value,
    activeStage: activeStage.value,
  })
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await projectsService.getWorkspace(projectId.value)
    workspace.value = data
    nodes.value = [...data.nodes]
    const qEpisode = typeof route.query.episodeId === 'string' ? route.query.episodeId : ''
    const qStage = route.query.stage
    activeNodeId.value =
      (qEpisode && nodes.value.some((n) => n.id === qEpisode) ? qEpisode : null) ||
      data.activeNodeId
    if (qStage === 'script' || qStage === 'assets' || qStage === 'storyboard') {
      activeStage.value = qStage
    } else {
      activeStage.value = data.activeStage
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : t('projects.loadFailed')
    workspace.value = null
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(projectId, load)

function goBack() {
  router.push({ name: 'studio', query: { mode: 'pipeline' } })
}

async function selectNode(id: string) {
  const node = nodes.value.find((n) => n.id === id)
  if (!node || node.type !== 'episode') return
  activeNodeId.value = id
  if (node.stage) activeStage.value = node.stage
  await persistWorkspace()
}

async function addEpisode(name: string) {
  const node = await projectsService.addEpisode(projectId.value, name)
  nodes.value = [...nodes.value, node]
  activeNodeId.value = node.id
  activeStage.value = 'script'
}

function onScriptImported() {
  const node = nodes.value.find((n) => n.id === activeNodeId.value)
  if (node) node.statusLabel = t('projects.statusScriptImported')
  void persistWorkspace()
}

const STAGE_NEXT_KEY: Partial<Record<WorkflowStageId, string>> = {
  assets: 'projects.statusAssets',
  storyboard: 'projects.statusStoryboard',
}

async function onNextStep() {
  const order: WorkflowStageId[] = ['script', 'assets', 'storyboard']
  const idx = order.indexOf(activeStage.value)
  const next = order[idx + 1]
  if (!next) return
  const node = nodes.value.find((n) => n.id === activeNodeId.value)
  if (node) {
    node.stage = next
    node.statusLabel = t(STAGE_NEXT_KEY[next] ?? 'projects.stageScript')
  }
  activeStage.value = next
  await persistWorkspace()
}

async function renameEpisode(id: string, name: string) {
  const node = await projectsService.renameEpisode(projectId.value, id, name)
  const local = nodes.value.find((n) => n.id === id)
  if (local) local.name = node.name
}

async function deleteEpisode(id: string) {
  try {
    await projectsService.deleteEpisode(projectId.value, id)
  } catch (e) {
    alert(e instanceof Error ? e.message : t('projects.deleteEpisodeFailed'))
    return
  }
  const idx = nodes.value.findIndex((n) => n.id === id)
  if (idx < 0) return
  nodes.value.splice(idx, 1)
  if (activeNodeId.value === id) {
    const next = nodes.value.find((n) => n.type === 'episode')
    activeNodeId.value = next?.id ?? null
    if (next?.stage) activeStage.value = next.stage
  }
  await persistWorkspace()
}
</script>

<template>
  <div class="app ws-app">
    <div v-if="loading" class="ws-boot">{{ t('projects.loadingWorkspace') }}</div>

    <div v-else-if="error" class="ws-boot">
      <p>{{ error }}</p>
      <button type="button" class="asset-btn primary" @click="goBack">
        {{ t('projects.backToLibrary') }}
      </button>
    </div>

    <template v-else-if="workspace">
      <header class="ws-topbar">
        <div class="ws-topbar-left">
          <button type="button" class="ws-back" @click="goBack">
            <NavIcon name="back" />
            {{ t('projects.title') }}
          </button>
          <div class="ws-project-title">
            <h1>{{ projectDisplayName }}</h1>
            <p>
              <span v-if="workspace.project.styleLabel">{{ workspace.project.styleLabel }}</span>
              <span v-if="workspace.project.aspectRatio"> · {{ workspace.project.aspectRatio }}</span>
            </p>
          </div>
          <EpisodeSwitcher
            :nodes="nodes"
            :active-node-id="activeNodeId"
            :compact="episodeCount <= 1"
            @select="selectNode"
            @add-episode="addEpisode"
            @rename-episode="renameEpisode"
            @delete-episode="deleteEpisode"
          />
        </div>
        <button
          type="button"
          class="assets-icon-btn"
          :title="t('common.theme')"
          @click="toggleTheme($event.clientX, $event.clientY)"
        >
          <NavIcon :name="themeIconKey" />
        </button>
      </header>

      <div class="ws-body ws-body-full">
        <div class="ws-main">
          <WorkflowNav :active-stage="activeStage" @change="activeStage = $event" />
          <WorkflowStageHost
            :stage="activeStage"
            :episode="activeEpisode"
            :project-name="projectDisplayName"
            :project-id="projectId"
            @script-imported="onScriptImported"
            @next-step="onNextStep"
          />
        </div>
      </div>
    </template>
  </div>
</template>
