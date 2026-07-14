<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { projectsService } from '@/api'
import type { ProjectTreeNode, ProjectWorkspace, WorkflowStageId } from '@/types'
import { useTheme } from '@/composables/useTheme'
import NavIcon from '@/components/shared/NavIcon.vue'
import EpisodeSwitcher from '@/components/workspace/EpisodeSwitcher.vue'
import WorkflowNav from '@/components/workspace/WorkflowNav.vue'
import WorkflowStageHost from '@/components/workspace/WorkflowStageHost.vue'

/** 项目制作工作台 — 剧集目录 + 四段工作流骨架 */
const route = useRoute()
const router = useRouter()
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

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await projectsService.getWorkspace(projectId.value)
    workspace.value = data
    nodes.value = [...data.nodes]
    activeNodeId.value = data.activeNodeId
    activeStage.value = data.activeStage
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加载失败'
    workspace.value = null
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(projectId, load)

function goBack() {
  router.push({ name: 'studio' })
}

function selectNode(id: string) {
  const node = nodes.value.find((n) => n.id === id)
  if (!node || node.type !== 'episode') return
  activeNodeId.value = id
  if (node.stage) activeStage.value = node.stage
}

function addEpisode(name: string) {
  const node: ProjectTreeNode = {
    id: `ep_${Date.now()}`,
    name,
    type: 'episode',
    parentId: null,
    order: nodes.value.length,
    stage: 'script',
    statusLabel: '待开始',
  }
  nodes.value.push(node)
  activeNodeId.value = node.id
  activeStage.value = 'script'
}

function onScriptImported() {
  const node = nodes.value.find((n) => n.id === activeNodeId.value)
  if (node) node.statusLabel = '剧本已导入'
}

const STAGE_NEXT_LABEL: Partial<Record<WorkflowStageId, string>> = {
  assets: '资产整理',
  storyboard: '分镜制作',
}

function onNextStep() {
  const order: WorkflowStageId[] = ['script', 'assets', 'storyboard']
  const idx = order.indexOf(activeStage.value)
  const next = order[idx + 1]
  if (!next) return
  const node = nodes.value.find((n) => n.id === activeNodeId.value)
  if (node) {
    node.stage = next
    node.statusLabel = STAGE_NEXT_LABEL[next] ?? next
  }
  activeStage.value = next
}

function renameEpisode(id: string, name: string) {
  const node = nodes.value.find((n) => n.id === id)
  if (!node) return
  node.name = name
  node.statusLabel = node.statusLabel || '待开始'
}

function deleteEpisode(id: string) {
  const idx = nodes.value.findIndex((n) => n.id === id)
  if (idx < 0) return
  nodes.value.splice(idx, 1)
  if (activeNodeId.value === id) {
    const next = nodes.value.find((n) => n.type === 'episode')
    activeNodeId.value = next?.id ?? null
    if (next?.stage) activeStage.value = next.stage
  }
}
</script>

<template>
  <div class="app ws-app">
    <div v-if="loading" class="ws-boot">加载项目中…</div>

    <div v-else-if="error" class="ws-boot">
      <p>{{ error }}</p>
      <button type="button" class="asset-btn primary" @click="goBack">返回项目库</button>
    </div>

    <template v-else-if="workspace">
      <header class="ws-topbar">
        <div class="ws-topbar-left">
          <button type="button" class="ws-back" @click="goBack">
            <NavIcon name="back" />
            项目库
          </button>
          <div class="ws-project-title">
            <h1>{{ workspace.project.name }}</h1>
            <p>
              <span v-if="workspace.project.styleLabel">{{ workspace.project.styleLabel }}</span>
              <span v-if="workspace.project.aspectRatio"> · {{ workspace.project.aspectRatio }}</span>
            </p>
          </div>
          <EpisodeSwitcher
            :nodes="nodes"
            :active-node-id="activeNodeId"
            @select="selectNode"
            @add-episode="addEpisode"
            @rename-episode="renameEpisode"
            @delete-episode="deleteEpisode"
          />
        </div>
        <button type="button" class="assets-icon-btn" title="切换主题" @click="toggleTheme($event.clientX, $event.clientY)">
          <NavIcon :name="themeIconKey" />
        </button>
      </header>

      <div class="ws-body ws-body-full">
        <div class="ws-main">
          <WorkflowNav :active-stage="activeStage" @change="activeStage = $event" />
          <WorkflowStageHost
            :stage="activeStage"
            :episode="activeEpisode"
            :project-name="workspace.project.name"
            @script-imported="onScriptImported"
            @next-step="onNextStep"
          />
        </div>
      </div>
    </template>
  </div>
</template>
