<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { projectsService } from '@/api'
import type { ProjectTreeNode, ProjectWorkspace } from '@/types'
import { useTheme } from '@/composables/useTheme'
import NavIcon from '@/components/shared/NavIcon.vue'
import { mergeOrigin, readNavOrigin } from '@/utils/navOrigin'
import StoryboardEditor, {
  type StoryboardMode,
} from '@/components/workspace/stages/StoryboardEditor.vue'

/** 分镜独立页 — 从分集视频跳转进入，不嵌在工作台阶段里 */
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { themeIconKey, toggleTheme } = useTheme()

const loading = ref(true)
const error = ref('')
const workspace = ref<ProjectWorkspace | null>(null)
const episode = ref<ProjectTreeNode | null>(null)

const projectId = computed(() => String(route.params.id || ''))
const episodeId = computed(() => String(route.query.episodeId || ''))
const mode = computed<StoryboardMode>(() => (route.query.mode === 'free' ? 'free' : 'agent'))

const projectDisplayName = computed(() => {
  const p = workspace.value?.project
  if (!p) return ''
  if (p.untitled || !p.name.trim()) return t('projects.untitledLabel')
  return p.name
})

const episodeLabel = computed(() => {
  const name = episode.value?.name?.trim()
  if (name) return name
  return t('storyboard.untitledEpisode')
})

const modeLabel = computed(() =>
  mode.value === 'free' ? t('storyboard.modeFree') : t('storyboard.modeAgent'),
)

async function load() {
  loading.value = true
  error.value = ''
  episode.value = null
  try {
    if (!projectId.value || !episodeId.value) {
      error.value = t('storyboard.pageMissing')
      return
    }
    const data = await projectsService.getWorkspace(projectId.value)
    workspace.value = data
    const node = data.nodes.find((n) => n.id === episodeId.value && n.type === 'episode')
    if (!node) {
      error.value = t('storyboard.pageMissing')
      return
    }
    episode.value = node
    await projectsService.saveWorkspaceState(projectId.value, {
      nodes: data.nodes,
      activeNodeId: node.id,
      activeStage: 'storyboard',
    })
  } catch (e) {
    error.value = e instanceof Error ? e.message : t('projects.loadFailed')
    workspace.value = null
  } finally {
    loading.value = false
  }
}

watch([projectId, episodeId], load, { immediate: true })

function goBack() {
  router.push({
    name: 'project-workspace',
    params: { id: projectId.value },
    query: mergeOrigin(
      { stage: 'storyboard', episodeId: episodeId.value || undefined },
      readNavOrigin(route.query),
    ),
  })
}
</script>

<template>
  <div class="app ws-app">
    <div v-if="loading" class="ws-boot">{{ t('storyboard.loading') }}</div>

    <div v-else-if="error" class="ws-boot">
      <p>{{ error }}</p>
      <button type="button" class="asset-btn primary" @click="goBack">
        {{ t('storyboard.backToList') }}
      </button>
    </div>

    <template v-else-if="episode">
      <header class="ws-chrome">
        <div class="ws-chrome-left">
          <button type="button" class="ws-back" :title="t('storyboard.backToList')" @click="goBack">
            <NavIcon name="back" />
          </button>
          <div class="sb-page-title">
            <span class="ws-name-text">{{ projectDisplayName }}</span>
            <span class="ws-name-sep" aria-hidden="true">/</span>
            <span class="ws-name-sub">{{ episodeLabel }}</span>
          </div>
        </div>
        <p class="sb-page-mode">{{ modeLabel }}</p>
        <div class="ws-chrome-right">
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

      <div class="ws-body ws-body-full">
        <div class="ws-main">
          <StoryboardEditor
            :episode="episode"
            :project-id="projectId"
            :mode="mode"
            @back="goBack"
          />
        </div>
      </div>
    </template>
  </div>
</template>
