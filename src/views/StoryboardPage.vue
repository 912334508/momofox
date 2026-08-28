<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { projectsService } from '@/api'
import type { ProjectTreeNode, ProjectWorkspace } from '@/types'
import { useTheme } from '@/composables/useTheme'
import NavIcon from '@/components/shared/NavIcon.vue'
import { mergeOrigin, readNavOrigin } from '@/utils/navOrigin'
import { ensureWorkspaceEpisodesMatchAnalysis } from '@/canvas/projectCanvasAdapter'
import EpisodeSwitcher from '@/components/workspace/EpisodeSwitcher.vue'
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

const episodeNodes = computed(() => workspace.value?.nodes ?? [])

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
    const data = await ensureWorkspaceEpisodesMatchAnalysis(projectId.value)
    workspace.value = data
    const node =
      data.nodes.find((n) => n.id === episodeId.value && n.type === 'episode') ??
      data.nodes.filter((n) => n.type === 'episode').sort((a, b) => a.order - b.order)[0]
    if (!node) {
      error.value = t('storyboard.pageMissing')
      return
    }
    if (node.id !== episodeId.value) {
      await router.replace({
        name: 'storyboard-editor',
        params: { id: projectId.value },
        query: mergeOrigin(
          { episodeId: node.id, mode: mode.value },
          readNavOrigin(route.query),
        ),
      })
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

async function switchEpisode(id: string) {
  if (!id || id === episodeId.value) return
  await router.replace({
    name: 'storyboard-editor',
    params: { id: projectId.value },
    query: mergeOrigin(
      { episodeId: id, mode: mode.value },
      readNavOrigin(route.query),
    ),
  })
}

async function onRenameEpisode(id: string, name: string) {
  await projectsService.renameEpisode(projectId.value, id, name)
  await load()
}

async function onDeleteEpisode(id: string) {
  await projectsService.deleteEpisode(projectId.value, id)
  if (id === episodeId.value) {
    const next = episodeNodes.value
      .filter((n) => n.type === 'episode' && n.id !== id)
      .sort((a, b) => a.order - b.order)[0]
    if (next) await switchEpisode(next.id)
    else await router.push({ name: 'home' })
    return
  }
  await load()
}
</script>

<template>
  <div class="app ws-app">
    <div v-if="loading" class="ws-boot">{{ t('storyboard.loading') }}</div>

    <div v-else-if="error" class="ws-boot">
      <p>{{ error }}</p>
    </div>

    <template v-else-if="episode">
      <header class="ws-chrome">
        <div class="ws-chrome-left">
          <div class="sb-page-title">
            <span class="ws-name-text">{{ projectDisplayName }}</span>
            <span class="ws-name-sep" aria-hidden="true">/</span>
            <EpisodeSwitcher
              :nodes="episodeNodes"
              :active-node-id="episodeId"
              @select="switchEpisode"
              @rename-episode="onRenameEpisode"
              @delete-episode="onDeleteEpisode"
            />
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
          />
        </div>
      </div>
    </template>
  </div>
</template>
