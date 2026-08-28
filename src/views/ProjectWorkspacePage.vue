<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { projectsService } from '@/api'
import type {
  ProjectAspectRatio,
  ProjectStyleOption,
  ProjectTreeNode,
  ProjectWorkspace,
  WorkflowStageId,
} from '@/types'
import { useTheme } from '@/composables/useTheme'
import NavIcon from '@/components/shared/NavIcon.vue'
import WorkflowNav from '@/components/workspace/WorkflowNav.vue'
import WorkflowStageHost from '@/components/workspace/WorkflowStageHost.vue'
import { mergeOrigin, readNavOrigin } from '@/utils/navOrigin'

/** 项目制作工作台 — 截图式顶栏 + 可编辑项目名 */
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

const styleOptions = ref<ProjectStyleOption[]>([])
const styleMenuOpen = ref(false)
const aspectMenuOpen = ref(false)
const prefsRef = ref<HTMLElement | null>(null)

const editingName = ref(false)
const nameDraft = ref('')
const nameSaving = ref(false)
const nameInputRef = ref<HTMLInputElement | null>(null)

const ASPECT_IDS: ProjectAspectRatio[] = ['16:9', '9:16', '1:1', '4:3', '3:4']
const ASPECT_KEY: Record<ProjectAspectRatio, string> = {
  '16:9': 'projects.aspect_16_9',
  '9:16': 'projects.aspect_9_16',
  '1:1': 'projects.aspect_1_1',
  '4:3': 'projects.aspect_4_3',
  '3:4': 'projects.aspect_3_4',
}

onClickOutside(prefsRef, () => {
  styleMenuOpen.value = false
  aspectMenuOpen.value = false
})

const projectId = computed(() => String(route.params.id || ''))

const activeEpisode = computed(
  () => nodes.value.find((n) => n.id === activeNodeId.value && n.type === 'episode') ?? null,
)

const episodes = computed(() =>
  nodes.value.filter((n) => n.type === 'episode').sort((a, b) => a.order - b.order),
)

const projectDisplayName = computed(() => {
  const p = workspace.value?.project
  if (!p) return ''
  if (p.untitled || !p.name.trim()) return t('projects.untitledLabel')
  return p.name
})

const selectedStyle = computed(() => {
  const id = workspace.value?.project.styleId
  return styleOptions.value.find((s) => s.id === id) ?? styleOptions.value[0] ?? null
})

const aspectLabel = computed(() => {
  const ratio = workspace.value?.project.aspectRatio ?? '16:9'
  if (ratio === '16:9') return t('projects.aspectDefault')
  return t(ASPECT_KEY[ratio] ?? 'projects.aspectDefault')
})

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
    const [data, styles] = await Promise.all([
      projectsService.getWorkspace(projectId.value),
      projectsService.getStyles(),
    ])
    workspace.value = data
    styleOptions.value = styles
    nodes.value = [...data.nodes]
    const qEpisode = typeof route.query.episodeId === 'string' ? route.query.episodeId : ''
    const qStage = route.query.stage
    const origin = readNavOrigin(route.query)

    if (qStage === 'storyboard') {
      const epId =
        (qEpisode && data.nodes.some((n) => n.id === qEpisode) ? qEpisode : null) ||
        data.activeNodeId
      if (epId) {
        await router.replace({
          name: 'storyboard-editor',
          params: { id: projectId.value },
          query: mergeOrigin({ episodeId: epId, mode: 'agent' }, origin),
        })
        return
      }
    }

    activeNodeId.value =
      (qEpisode && nodes.value.some((n) => n.id === qEpisode) ? qEpisode : null) ||
      data.activeNodeId
    if (qStage === 'script' || qStage === 'assets') {
      activeStage.value = qStage
    } else {
      activeStage.value = data.activeStage === 'storyboard' ? 'assets' : data.activeStage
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
  if (next === 'storyboard' && activeNodeId.value) {
    await router.push({
      name: 'storyboard-editor',
      params: { id: projectId.value },
      query: mergeOrigin(
        { episodeId: activeNodeId.value, mode: 'agent' },
        readNavOrigin(route.query),
      ),
    })
    return
  }
  const node = nodes.value.find((n) => n.id === activeNodeId.value)
  if (node) {
    node.stage = next
    node.statusLabel = t(STAGE_NEXT_KEY[next] ?? 'projects.stageScript')
  }
  activeStage.value = next
  await persistWorkspace()
}

async function startEditName() {
  if (!workspace.value) return
  nameDraft.value = workspace.value.project.untitled ? '' : workspace.value.project.name
  editingName.value = true
  await nextTick()
  nameInputRef.value?.focus()
  nameInputRef.value?.select()
}

async function saveName() {
  if (!workspace.value || nameSaving.value || !editingName.value) return
  nameSaving.value = true
  try {
    const updated = await projectsService.renameProject(projectId.value, nameDraft.value)
    workspace.value = { ...workspace.value, project: updated }
    editingName.value = false
  } finally {
    nameSaving.value = false
  }
}

function cancelEditName() {
  editingName.value = false
}

async function selectStyle(style: ProjectStyleOption) {
  if (!workspace.value) return
  styleMenuOpen.value = false
  const updated = await projectsService.updateProject(projectId.value, {
    styleId: style.id,
    styleLabel: style.label,
    cover: style.cover,
  })
  workspace.value = { ...workspace.value, project: updated }
}

async function selectAspect(ratio: ProjectAspectRatio) {
  if (!workspace.value) return
  aspectMenuOpen.value = false
  const updated = await projectsService.updateProject(projectId.value, { aspectRatio: ratio })
  workspace.value = { ...workspace.value, project: updated }
}

function toggleStyleMenu() {
  styleMenuOpen.value = !styleMenuOpen.value
  if (styleMenuOpen.value) aspectMenuOpen.value = false
}

function toggleAspectMenu() {
  aspectMenuOpen.value = !aspectMenuOpen.value
  if (aspectMenuOpen.value) styleMenuOpen.value = false
}

async function onStageChange(stage: WorkflowStageId) {
  if (stage === 'storyboard' && activeNodeId.value) {
    await router.push({
      name: 'storyboard-editor',
      params: { id: projectId.value },
      query: mergeOrigin(
        { episodeId: activeNodeId.value, mode: 'agent' },
        readNavOrigin(route.query),
      ),
    })
    return
  }
  activeStage.value = stage
  await persistWorkspace()
}

function onSelectEpisode(id: string) {
  activeNodeId.value = id
  void persistWorkspace()
}

async function onEpisodesChanged() {
  if (!projectId.value) return
  const data = await projectsService.getWorkspace(projectId.value)
  nodes.value = [...data.nodes]
  workspace.value = data
}
</script>

<template>
  <div class="app ws-app">
    <div v-if="loading" class="ws-boot">{{ t('projects.loadingWorkspace') }}</div>

    <div v-else-if="error" class="ws-boot">
      <p>{{ error }}</p>
    </div>

    <template v-else-if="workspace">
      <header class="ws-chrome">
        <div class="ws-chrome-left">
          <div class="ws-name-block">
            <input
              v-if="editingName"
              ref="nameInputRef"
              v-model="nameDraft"
              type="text"
              class="ws-name-input"
              maxlength="40"
              :placeholder="t('projects.formNamePlaceholderOptional')"
              :disabled="nameSaving"
              @keydown.enter.prevent="saveName"
              @keydown.esc.prevent="cancelEditName"
              @blur="saveName"
            />
            <button
              v-else
              type="button"
              class="ws-name-btn"
              :title="t('projects.renameHint')"
              @click="startEditName"
            >
              <span class="ws-name-text">{{ projectDisplayName }}</span>
            </button>
          </div>
        </div>

        <WorkflowNav :active-stage="activeStage" @change="onStageChange" />

        <div ref="prefsRef" class="ws-chrome-right">
          <div class="ws-prefs">
            <button type="button" class="ws-pref-style" @click="toggleStyleMenu">
              <img
                v-if="selectedStyle?.cover"
                class="ws-pref-thumb"
                :src="selectedStyle.cover"
                :alt="selectedStyle.label"
              />
              <span class="ws-pref-label">{{
                selectedStyle?.label ?? t('projects.formSelectStyle')
              }}</span>
              <span class="ws-pref-caret">▾</span>
            </button>
            <span class="ws-pref-divider" aria-hidden="true" />
            <button type="button" class="ws-pref-aspect" @click="toggleAspectMenu">
              <span class="ws-pref-label">{{ aspectLabel }}</span>
              <span class="ws-pref-caret">▾</span>
            </button>

            <div v-if="styleMenuOpen" class="ws-pref-menu ws-pref-menu-style">
              <button
                v-for="style in styleOptions"
                :key="style.id"
                type="button"
                class="ws-pref-option"
                :class="{ active: selectedStyle?.id === style.id }"
                @click="selectStyle(style)"
              >
                <img class="ws-pref-thumb" :src="style.cover" :alt="style.label" />
                <span>
                  <strong>{{ style.label }}</strong>
                  <small>{{ style.desc }}</small>
                </span>
              </button>
            </div>

            <div v-if="aspectMenuOpen" class="ws-pref-menu ws-pref-menu-aspect">
              <button
                v-for="id in ASPECT_IDS"
                :key="id"
                type="button"
                class="ws-pref-option"
                :class="{ active: workspace.project.aspectRatio === id }"
                @click="selectAspect(id)"
              >
                <strong>{{ t(ASPECT_KEY[id]) }}</strong>
              </button>
            </div>
          </div>

          <button
            type="button"
            class="assets-icon-btn"
            :title="t('common.theme')"
            @click="toggleTheme($event.clientX, $event.clientY)"
          >
            <NavIcon :name="themeIconKey" />
          </button>
        </div>
      </header>

      <div id="ws-flow-actions" class="ws-flow-extra" />

      <div class="ws-body ws-body-full">
        <div class="ws-main">
          <WorkflowStageHost
            :stage="activeStage"
            :episode="activeEpisode"
            :episodes="episodes"
            :project-name="projectDisplayName"
            :project-id="projectId"
            @script-imported="onScriptImported"
            @next-step="onNextStep"
            @select-episode="onSelectEpisode"
            @episodes-changed="onEpisodesChanged"
          />
        </div>
      </div>
    </template>
  </div>
</template>
