<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { onClickOutside } from '@vueuse/core'
import { examplesService, projectsService } from '@/api'
import { HOME_PANEL_SWITCH_KEY } from '@/constants/homePanel'
import HomeBanner from '@/components/home/HomeBanner.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import type { HomeBannerSlide } from '@/components/home/HomeBanner.vue'
import type { ExampleCategory, ExampleItem, ProjectItem } from '@/types'
import type { CanvasScriptSourceKind } from '@/types/canvas'
import { isSupportedScriptFile, readDocumentText, scriptAcceptAttr } from '@/utils/readDocument'
import { formatClicks, formatRelativeTime } from '@/utils/format'
import {
  createEpisodeSoloMediaNode,
  ensureEpisodeCanvas,
  writeEpisodeScriptBody,
} from '@/canvas/projectCanvasAdapter'

/** 创作首页面板 — Banner + 输入区 + 创作入口 + 胶片行 + 分类示例（数据仍走 mock） */
const { t, te } = useI18n()
const router = useRouter()
const switchHomePanel = inject(HOME_PANEL_SWITCH_KEY)

const CREATE_EXAMPLE_PAGE_SIZE = 12
const HOT_EXAMPLE_TAB_ID = 'hot'
const CATEGORY_ORDER: ExampleCategory[] = [
  'shortDrama',
  'ecommerce',
  'hot',
  'wangzhe',
  'canvas',
  'film',
  'ads',
  'anime',
  'edu',
]

type HomeCreateEntry = 'video' | 'image' | 'audio' | 'script'

const CREATE_ENTRIES: { id: HomeCreateEntry; icon: string }[] = [
  { id: 'video', icon: 'genVideo' },
  { id: 'image', icon: 'genImage' },
  { id: 'audio', icon: 'genAudio' },
  { id: 'script', icon: 'genScript' },
]

const EPISODE_PRESETS = [5, 10, 30, 60, 80, 100] as const

const starting = ref(false)
const examplesLoading = ref(true)
const allExamples = ref<ExampleItem[]>([])
const activeExampleTab = ref(HOT_EXAMPLE_TAB_ID)
const recentProjects = ref<ProjectItem[]>([])
const promptText = ref('')
const pendingScriptFile = ref<{ name: string; bodyText: string } | null>(null)
const scriptSourceKind = ref<CanvasScriptSourceKind>('screenplay')
const scriptFileInput = ref<HTMLInputElement | null>(null)
const homeEpisodeCount = ref(10)
const episodeMenuOpen = ref(false)
const episodeCustomMode = ref(false)
const episodeCustomDraft = ref('')
const episodePickerRef = ref<HTMLElement | null>(null)

onClickOutside(episodePickerRef, () => {
  episodeMenuOpen.value = false
  episodeCustomMode.value = false
})

const pendingScriptFormat = computed(() => {
  const name = pendingScriptFile.value?.name ?? ''
  const m = name.match(/\.([^.]+)$/)
  return m ? m[1].toUpperCase() : ''
})

const canvasPromptBody = computed(
  () => pendingScriptFile.value?.bodyText.trim() ?? promptText.value.trim(),
)

const promptPlaceholder = computed(() =>
  scriptSourceKind.value === 'novel'
    ? t('canvas.scriptConsole.placeholderNovel')
    : t('canvas.scriptConsole.placeholderScreenplay'),
)

const episodeCountLabel = computed(() =>
  t('canvas.scriptConsole.episodeCountLabel', { n: homeEpisodeCount.value }),
)

const BANNER_IMAGES: Record<string, string> = {
  wan30: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=960&q=70',
  featured: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=960&q=70',
  studio: 'https://images.unsplash.com/photo-1478720568477-152d9b164e26?auto=format&fit=crop&w=960&q=70',
  canvas: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=960&q=70',
}

const BANNER_IDS = ['wan30', 'featured', 'studio', 'canvas'] as const

const TAPE_COVER_IMAGES = [
  'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=640&q=80',
  'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=640&q=80',
  'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=640&q=80',
  'https://images.unsplash.com/photo-1547483238-f400e65ccd56?auto=format&fit=crop&w=640&q=80',
] as const

const bannerSlides = computed<HomeBannerSlide[]>(() =>
  BANNER_IDS.map((id) => ({
    id,
    kicker: t(`create.home.banner.${id}.kicker`),
    title: t(`create.home.banner.${id}.title`),
    sub: t(`create.home.banner.${id}.sub`),
    image: BANNER_IMAGES[id],
  })),
)

const recentTape = computed(() => recentProjects.value.slice(0, 4))

const exampleCategoryTabs = computed(() => {
  const present = new Set(
    allExamples.value.map((item) => item.category).filter((id): id is ExampleCategory => Boolean(id)),
  )
  const tabs: { id: string; label: string; hot?: boolean }[] = [
    { id: HOT_EXAMPLE_TAB_ID, label: categoryLabel(HOT_EXAMPLE_TAB_ID), hot: true },
  ]
  for (const id of CATEGORY_ORDER) {
    if (id === HOT_EXAMPLE_TAB_ID || !present.has(id)) continue
    tabs.push({ id, label: categoryLabel(id) })
  }
  return tabs
})

const visibleExamples = computed(() => {
  let list = [...allExamples.value]
  if (activeExampleTab.value === HOT_EXAMPLE_TAB_ID) {
    list.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime() || b.clicks - a.clicks,
    )
  } else {
    list = list.filter((item) => item.category === activeExampleTab.value)
  }
  return list.slice(0, CREATE_EXAMPLE_PAGE_SIZE)
})

const showExamplesSection = computed(
  () => examplesLoading.value || exampleCategoryTabs.value.length > 0 || visibleExamples.value.length > 0,
)

function categoryLabel(id: string) {
  const key = `examples.categories.${id}`
  return te(key) ? t(key) : id
}

async function refreshRecent() {
  const projects = await projectsService.getProjects()
  recentProjects.value = projects
    .filter((p) => p.status !== 'archived')
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 12)
}

onMounted(async () => {
  try {
    const [exampleList] = await Promise.all([examplesService.getExamples(), refreshRecent()])
    allExamples.value = exampleList
  } finally {
    examplesLoading.value = false
  }
})

function displayName(project: ProjectItem) {
  if (project.untitled || !project.name.trim()) return t('projects.untitledLabel')
  return project.name
}

function editedLabel(project: ProjectItem) {
  return t('create.home.lastEdited', { time: formatRelativeTime(project.updatedAt) })
}

function tapeCoverUrl(project: ProjectItem, index: number) {
  const url = project.cover?.trim()
  if (url) return url
  return TAPE_COVER_IMAGES[index % TAPE_COVER_IMAGES.length]
}

function clampEpisodeCount(n: number) {
  return Math.max(1, Math.min(n, 200))
}

function toggleEpisodeMenu() {
  if (starting.value) return
  episodeMenuOpen.value = !episodeMenuOpen.value
  if (!episodeMenuOpen.value) episodeCustomMode.value = false
}

function pickHomeEpisodeCount(n: number) {
  homeEpisodeCount.value = clampEpisodeCount(n)
  episodeMenuOpen.value = false
  episodeCustomMode.value = false
  episodeCustomDraft.value = ''
}

function startCustomEpisode() {
  episodeCustomMode.value = true
  episodeCustomDraft.value = String(homeEpisodeCount.value)
  void nextTick(() => {
    const el = episodePickerRef.value?.querySelector<HTMLInputElement>('.script-ep-custom-input')
    el?.focus()
    el?.select()
  })
}

function confirmCustomEpisode() {
  const n = Number.parseInt(episodeCustomDraft.value, 10)
  if (!Number.isFinite(n) || n < 1) return
  pickHomeEpisodeCount(n)
}

/** 新建 mock 画布项目；剧本入口写正文，媒体入口只放对应节点 */
async function enterCanvas(options?: {
  bodyText?: string
  scriptSourceKind?: CanvasScriptSourceKind
  scriptSourceFileName?: string
  focusKind?: HomeCreateEntry
}) {
  if (starting.value) return
  starting.value = true
  try {
    const styles = await projectsService.getStyles()
    const style = styles[0]
    const body = options?.bodyText?.trim() ?? ''
    const focusKind = options?.focusKind ?? 'script'
    const sourceKind = options?.scriptSourceKind ?? scriptSourceKind.value
    const isMedia = focusKind === 'video' || focusKind === 'image' || focusKind === 'audio'
    const novelEpisodeCount =
      !isMedia && sourceKind === 'novel' ? clampEpisodeCount(homeEpisodeCount.value) : 1
    const item = await projectsService.createProject({
      untitled: true,
      mode: 'canvas',
      contentSource:
        !isMedia && body ? (sourceKind === 'novel' ? 'novel' : 'screenplay') : 'blank',
      episodeCount: novelEpisodeCount,
      persist: true,
      cover: style?.cover ?? null,
      styleId: style?.id,
      styleLabel: style?.label,
      aspectRatio: '16:9',
      summary: t('projects.summaryFallback', {
        style: style?.label ?? t('projects.defaultStyle'),
        aspect: '16:9',
      }),
      tags: style?.label ? [style.label] : [],
      stageLabel: t('projects.stageCanvas'),
    })
    await refreshRecent()
    const episodeId = await projectsService.getActiveEpisodeId(item.id)
    const key = { projectId: item.id, episodeId }
    let focusNodeId: string | undefined

    if (isMedia) {
      focusNodeId = await createEpisodeSoloMediaNode(key, focusKind, {
        name: t(`create.home.entries.${focusKind}`),
        ...(body ? { prompt: body } : {}),
      })
    } else if (body) {
      const doc = await writeEpisodeScriptBody(key, body, {
        scriptSourceKind: sourceKind,
        scriptSourceFileName: options?.scriptSourceFileName,
        markReady: true,
      })
      focusNodeId = doc.nodes.find((n) => n.type === 'script')?.id
    } else {
      const { scriptNode } = await ensureEpisodeCanvas(key)
      focusNodeId = scriptNode.id
    }

    await router.push({
      name: 'canvas',
      query: {
        projectId: item.id,
        episodeId,
        origin: 'home',
        ...(focusNodeId ? { nodeId: focusNodeId } : {}),
      },
    })
  } finally {
    starting.value = false
  }
}

function onPromptSubmit() {
  void enterCanvas({
    bodyText: canvasPromptBody.value,
    scriptSourceKind: scriptSourceKind.value,
    scriptSourceFileName: pendingScriptFile.value?.name,
    focusKind: 'script',
  })
}

function onCreateEntry(kind: HomeCreateEntry) {
  if (kind === 'script') {
    onPromptSubmit()
    return
  }
  void enterCanvas({
    bodyText: promptText.value.trim(),
    focusKind: kind,
  })
}

function onViewAll() {
  void router.push({ name: 'studio' })
}

function onViewAllExamples() {
  switchHomePanel?.('examples')
}

function onOpenExample(_example: ExampleItem) {
  switchHomePanel?.('examples')
}

async function onOpenProject(project: ProjectItem) {
  if (project.mode === 'canvas') {
    const episodeId = await projectsService.getActiveEpisodeId(project.id)
    await router.push({
      name: 'canvas',
      query: { projectId: project.id, episodeId, origin: 'home' },
    })
    return
  }
  await router.push({
    name: 'project-workspace',
    params: { id: project.id },
    query: { origin: 'home' },
  })
}

function clearPendingScriptFile() {
  pendingScriptFile.value = null
}

function selectScriptKind(kind: CanvasScriptSourceKind) {
  if (starting.value) return
  scriptSourceKind.value = kind
  if (kind !== 'novel') {
    episodeMenuOpen.value = false
    episodeCustomMode.value = false
  }
}

function openScriptFilePicker() {
  if (starting.value) return
  scriptFileInput.value?.click()
}

async function onScriptFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (!isSupportedScriptFile(file)) {
    alert(t('canvas.scriptConsole.fileTypeError'))
    input.value = ''
    return
  }
  try {
    const bodyText = await readDocumentText(file)
    pendingScriptFile.value = { name: file.name, bodyText }
    promptText.value = ''
  } catch {
    alert(t('canvas.scriptConsole.importFailed'))
  }
  input.value = ''
}

function onPromptKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    onPromptSubmit()
  }
}
</script>

<template>
  <div class="home-v2" :class="{ 'is-starting': starting }">
    <HomeBanner :slides="bannerSlides" />

    <div class="home-a2-layout">
      <div class="home-hero-center">
        <h1 class="home-hero-h1">
          {{ t('create.home.heroTitle') }} {{ t('create.home.heroHighlight') }}
        </h1>
      </div>

      <div class="glowing-prompt-frame">
        <div
          class="glowing-prompt-inner has-prompt-footer"
          :class="{ 'episode-menu-open': episodeMenuOpen }"
        >
          <div class="prompt-row">
            <div
              v-if="pendingScriptFile"
              class="script-composer-file home-prompt-file"
            >
              <div class="script-composer-file-icon">
                <NavIcon name="fileText" />
                <button
                  type="button"
                  class="script-composer-file-clear"
                  :title="t('workspaceScript.clearFile')"
                  :aria-label="t('workspaceScript.clearFile')"
                  :disabled="starting"
                  @click="clearPendingScriptFile"
                >
                  <NavIcon name="close" />
                </button>
              </div>
              <div class="script-composer-file-meta">
                <span class="script-composer-file-name">{{ pendingScriptFile.name }}</span>
                <span v-if="pendingScriptFormat" class="script-composer-file-format">
                  {{ pendingScriptFormat }}
                </span>
              </div>
            </div>
            <textarea
              v-else
              v-model="promptText"
              class="prompt-box-text"
              rows="2"
              :placeholder="promptPlaceholder"
              @keydown="onPromptKeydown"
            />
          </div>
          <div class="home-prompt-footer">
            <div class="home-prompt-footer-left">
              <div class="script-composer-toolbar home-prompt-script-toolbar">
                <div class="script-composer-left">
                  <button
                    type="button"
                    class="script-composer-plus"
                    :title="t('canvas.scriptConsole.uploadFile')"
                    :disabled="starting"
                    @click="openScriptFilePicker"
                  >
                    <NavIcon name="plus" />
                  </button>
                  <span class="script-composer-divider" />
                  <button
                    type="button"
                    class="script-composer-chip"
                    :class="{ active: scriptSourceKind === 'screenplay' }"
                    :disabled="starting"
                    @click="selectScriptKind('screenplay')"
                  >
                    <NavIcon name="fileText" />
                    {{ t('canvas.scriptConsole.screenplay') }}
                  </button>
                  <button
                    type="button"
                    class="script-composer-chip"
                    :class="{ active: scriptSourceKind === 'novel' }"
                    :disabled="starting"
                    @click="selectScriptKind('novel')"
                  >
                    <NavIcon name="book" />
                    {{ t('canvas.scriptConsole.novelOriginal') }}
                  </button>
                  <div
                    v-if="scriptSourceKind === 'novel'"
                    ref="episodePickerRef"
                    class="script-ep-picker"
                  >
                    <button
                      type="button"
                      class="script-composer-chip script-ep-trigger"
                      :class="{ open: episodeMenuOpen }"
                      :disabled="starting"
                      @click="toggleEpisodeMenu"
                    >
                      {{ episodeCountLabel }}
                      <NavIcon name="chevronDown" />
                    </button>
                    <div v-if="episodeMenuOpen" class="script-ep-menu" role="menu">
                      <button
                        v-for="n in EPISODE_PRESETS"
                        :key="n"
                        type="button"
                        class="script-ep-option"
                        :class="{ active: !episodeCustomMode && homeEpisodeCount === n }"
                        role="menuitem"
                        @click="pickHomeEpisodeCount(n)"
                      >
                        <span class="script-ep-dot" aria-hidden="true" />
                        <span>{{ t('canvas.scriptConsole.episodeCountLabel', { n }) }}</span>
                        <NavIcon
                          v-if="!episodeCustomMode && homeEpisodeCount === n"
                          name="check"
                        />
                      </button>
                      <div class="script-ep-custom-row">
                        <button
                          v-if="!episodeCustomMode"
                          type="button"
                          class="script-ep-option script-ep-custom-btn"
                          @click="startCustomEpisode"
                        >
                          <span class="script-ep-dot" aria-hidden="true" />
                          <span class="script-ep-custom-tag">{{
                            t('canvas.scriptConsole.episodeCustom')
                          }}</span>
                          <span>{{ t('canvas.scriptConsole.episodeUnit') }}</span>
                        </button>
                        <div v-else class="script-ep-custom-edit">
                          <input
                            v-model="episodeCustomDraft"
                            type="number"
                            class="script-ep-custom-input"
                            min="1"
                            max="200"
                            @keydown.enter.prevent="confirmCustomEpisode"
                          />
                          <span>{{ t('canvas.scriptConsole.episodeUnit') }}</span>
                          <button
                            type="button"
                            class="script-ep-custom-ok"
                            @click="confirmCustomEpisode"
                          >
                            {{ t('common.confirm') }}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <button
              class="btn-send"
              type="button"
              :title="t('create.home.shoot')"
              :disabled="starting"
              @click="onPromptSubmit"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </button>
          </div>
          <input
            ref="scriptFileInput"
            class="home-script-file-input"
            type="file"
            :accept="scriptAcceptAttr()"
            @change="onScriptFileChange"
          />
        </div>

        <nav class="home-create-entries" :aria-label="t('create.home.entriesLabel')">
          <button
            v-for="entry in CREATE_ENTRIES"
            :key="entry.id"
            type="button"
            class="home-create-entry"
            :class="`home-create-entry--${entry.id}`"
            :disabled="starting"
            @click="onCreateEntry(entry.id)"
          >
            <span class="home-create-entry-glow" aria-hidden="true" />
            <span class="home-create-entry-tile" aria-hidden="true">
              <NavIcon :name="entry.icon" />
            </span>
            <span class="home-create-entry-label">{{ t(`create.home.entries.${entry.id}`) }}</span>
          </button>
        </nav>
      </div>

      <section v-if="recentTape.length" class="home-sec-block">
        <header class="home-sec-header">
          <h2 class="home-sec-title">{{ t('create.home.recentTape') }}</h2>
          <button type="button" class="home-sec-action" @click="onViewAll">
            {{ t('create.home.enterWorkspace') }}
          </button>
        </header>

        <div class="home-project-row">
          <button
            v-for="(project, index) in recentTape"
            :key="project.id"
            type="button"
            class="home-project-card"
            @click="onOpenProject(project)"
          >
            <div class="home-project-split">
              <div class="home-project-pane home-project-pane--canvas">
                <NavIcon name="canvasWire" class="home-project-wire-icon" />
              </div>
              <div class="home-project-pane home-project-pane--cover">
                <img
                  class="home-project-pane-img"
                  :src="tapeCoverUrl(project, index)"
                  :alt="displayName(project)"
                />
              </div>
            </div>
            <div class="home-project-meta">
              <span class="home-project-name">{{ displayName(project) }}</span>
              <time class="home-project-edited">{{ editedLabel(project) }}</time>
            </div>
          </button>
        </div>
      </section>

      <section v-if="showExamplesSection" class="home-sec-block">
        <header class="home-sec-header home-sec-header--examples">
          <div class="home-ex-head-left">
            <h2 class="home-sec-title">{{ t('navTitle.examples') }}</h2>
            <nav class="home-ex-tabs" :aria-label="t('examples.categoriesLabel')">
              <button
                v-for="tab in exampleCategoryTabs"
                :key="tab.id"
                type="button"
                class="home-ex-tab"
                :class="{ active: activeExampleTab === tab.id }"
                @click="activeExampleTab = tab.id"
              >
                <span v-if="tab.hot" class="home-ex-tab-fire" aria-hidden="true">🔥</span>
                {{ tab.label }}
              </button>
            </nav>
          </div>
          <button type="button" class="home-sec-action" @click="onViewAllExamples">
            {{ t('create.viewAll') }} →
          </button>
        </header>

        <div v-if="visibleExamples.length" class="home-examples-row">
          <button
            v-for="ex in visibleExamples"
            :key="ex.id"
            type="button"
            class="home-ex-card"
            @click="onOpenExample(ex)"
          >
            <img :src="ex.img" :alt="ex.title" />
            <div class="home-ex-overlay">
              <h3 class="home-ex-title">{{ ex.title }}</h3>
              <div class="home-ex-meta">
                <span>{{ t('create.home.exampleClicks', { n: formatClicks(ex.clicks) }) }}</span>
              </div>
              <div v-if="ex.tags?.length" class="home-ex-tags">
                <span v-for="tag in ex.tags" :key="tag">{{ tag }}</span>
              </div>
            </div>
          </button>
        </div>
        <div v-else-if="examplesLoading" class="home-ex-loading">{{ t('common.loading') }}</div>
        <div v-else class="home-ex-empty">{{ t('examples.empty') }}</div>
      </section>
    </div>
  </div>
</template>
