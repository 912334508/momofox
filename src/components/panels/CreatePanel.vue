<script setup lang="ts">
import { computed, inject, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { createService, examplesService, projectsService } from '@/api'
import { HOME_PANEL_SWITCH_KEY } from '@/constants/homePanel'
import HomeBanner from '@/components/home/HomeBanner.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import type { HomeBannerSlide } from '@/components/home/HomeBanner.vue'
import type { CreateSkill, ExampleItem, ProjectItem, ProjectMode } from '@/types'
import type { CanvasScriptSourceKind } from '@/types/canvas'
import { isSupportedScriptFile, readDocumentText, scriptAcceptAttr } from '@/utils/readDocument'
import { formatClicks, formatDate, formatRelativeTime } from '@/utils/format'
import {
  ensureEpisodeCanvas,
  writeEpisodeScriptBody,
} from '@/canvas/projectCanvasAdapter'

/** 创作首页面板 — Banner + 输入区 + 胶片行 + 技能矩阵 */
const { t, te } = useI18n()
const router = useRouter()
const switchHomePanel = inject(HOME_PANEL_SWITCH_KEY)

const loading = ref(true)
const starting = ref(false)
const skills = ref<CreateSkill[]>([])
const examples = ref<ExampleItem[]>([])
const recentProjects = ref<ProjectItem[]>([])
const promptMode = ref<'canvas' | 'sandbox'>('canvas')
const promptText = ref('')
const pendingScriptFile = ref<{ name: string; bodyText: string } | null>(null)
const scriptSourceKind = ref<CanvasScriptSourceKind>('screenplay')
const scriptFileInput = ref<HTMLInputElement | null>(null)

const pendingScriptFormat = computed(() => {
  const name = pendingScriptFile.value?.name ?? ''
  const m = name.match(/\.([^.]+)$/)
  return m ? m[1].toUpperCase() : ''
})

const canvasPromptBody = computed(
  () => pendingScriptFile.value?.bodyText.trim() ?? promptText.value.trim(),
)

const promptPlaceholder = computed(() => {
  if (promptMode.value !== 'canvas') return t('create.home.promptPlaceholder')
  return scriptSourceKind.value === 'novel'
    ? t('canvas.scriptConsole.placeholderNovel')
    : t('canvas.scriptConsole.placeholderScreenplay')
})

const BANNER_IMAGES: Record<string, string> = {
  wan30: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=1400&q=80',
  featured: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=1400&q=80',
  studio: 'https://images.unsplash.com/photo-1478720568477-152d9b164e26?auto=format&fit=crop&w=1400&q=80',
  canvas: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1400&q=80',
}

const BANNER_IDS = ['wan30', 'featured', 'studio', 'canvas'] as const

/** 首页胶片卡右侧固定封面（按序轮换） */
const TAPE_COVER_IMAGES = [
  'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=640&q=80',
  'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=640&q=80',
  'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=640&q=80',
  'https://images.unsplash.com/photo-1547483238-f400e65ccd56?auto=format&fit=crop&w=640&q=80',
] as const

async function refreshRecent() {
  const projects = await projectsService.getProjects()
  recentProjects.value = projects
    .filter((p) => p.status !== 'archived')
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 12)
}

onMounted(async () => {
  const [page, exampleList] = await Promise.all([
    createService.getCreatePage(),
    examplesService.getExamples(),
    refreshRecent(),
  ])
  skills.value = page.skills ?? []
  examples.value = exampleList
  loading.value = false
})

const bannerSlides = computed<HomeBannerSlide[]>(() =>
  BANNER_IDS.map((id) => ({
    id,
    kicker: t(`create.home.banner.${id}.kicker`),
    title: t(`create.home.banner.${id}.title`),
    sub: t(`create.home.banner.${id}.sub`),
    cta: t(`create.home.banner.${id}.cta`),
    image: BANNER_IMAGES[id],
  })),
)

const recentTape = computed(() => recentProjects.value.slice(0, 4))

const featuredExamples = computed(() =>
  [...examples.value].sort((a, b) => b.clicks - a.clicks).slice(0, 6),
)

const promptChips = computed(() => [
  { key: 'cyber', text: t('create.home.chipCyber') },
  { key: 'wuxia', text: t('create.home.chipWuxia') },
  { key: 'character', text: t('create.home.chipCharacter') },
])

function skillTitle(id: string) {
  const key = `create.skills.items.${id}.title`
  return te(key) ? t(key) : id
}

function displayName(project: ProjectItem) {
  if (project.untitled || !project.name.trim()) return t('projects.untitledLabel')
  return project.name
}

function editedLabel(project: ProjectItem) {
  return t('create.home.lastEdited', { time: formatRelativeTime(project.updatedAt) })
}

function tapeCoverUrl(index: number) {
  return TAPE_COVER_IMAGES[index % TAPE_COVER_IMAGES.length]
}

/** 新建画布项目并进入剧集画布；有正文时写入主剧本节点并聚焦 */
async function enterCanvas(options?: {
  bodyText?: string
  scriptSourceKind?: CanvasScriptSourceKind
  scriptSourceFileName?: string
}) {
  if (starting.value) return
  starting.value = true
  try {
    const styles = await projectsService.getStyles()
    const style = styles[0]
    const body = options?.bodyText?.trim() ?? ''
    const sourceKind = options?.scriptSourceKind ?? scriptSourceKind.value
    const item = await projectsService.createProject({
      untitled: true,
      mode: 'canvas',
      contentSource: body
        ? sourceKind === 'novel'
          ? 'novel'
          : 'screenplay'
        : 'blank',
      episodeCount: 1,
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
    let scriptNodeId: string | undefined

    if (body) {
      const doc = await writeEpisodeScriptBody(key, body, {
        scriptSourceKind: sourceKind,
        scriptSourceFileName: options?.scriptSourceFileName,
        markReady: true,
      })
      scriptNodeId = doc.nodes.find((n) => n.type === 'script')?.id
    } else {
      const { scriptNode } = await ensureEpisodeCanvas(key)
      scriptNodeId = scriptNode.id
    }

    await router.push({
      name: 'canvas',
      query: {
        projectId: item.id,
        episodeId,
        origin: 'home',
        ...(scriptNodeId ? { nodeId: scriptNodeId } : {}),
      },
    })
  } finally {
    starting.value = false
  }
}

/** 默认参数新建未命名项目，并直接进入对应创作页 */
async function quickStart(mode: Extract<ProjectMode, 'pipeline' | 'canvas'>) {
  if (starting.value) return
  if (mode === 'canvas') {
    await enterCanvas()
    return
  }
  starting.value = true
  try {
    const styles = await projectsService.getStyles()
    const style = styles[0]
    const item = await projectsService.createProject({
      untitled: true,
      mode,
      contentSource: 'blank',
      episodeCount: 1,
      persist: false,
      cover: style?.cover ?? null,
      styleId: style?.id,
      styleLabel: style?.label,
      aspectRatio: '16:9',
      summary: t('projects.summaryFallback', {
        style: style?.label ?? t('projects.defaultStyle'),
        aspect: '16:9',
      }),
      tags: style?.label ? [style.label] : [],
      stageLabel: t('projects.stageScript'),
    })
    await router.push({
      name: 'project-workspace',
      params: { id: item.id },
      query: { origin: 'home' },
    })
  } finally {
    starting.value = false
  }
}

function goSandbox() {
  void router.push({ name: 'free-create' })
}

function onDirectLink() {
  if (promptMode.value === 'canvas') void enterCanvas()
  else goSandbox()
}

function onPromptSubmit() {
  if (promptMode.value === 'canvas') {
    void enterCanvas({
      bodyText: canvasPromptBody.value,
      scriptSourceKind: scriptSourceKind.value,
      scriptSourceFileName: pendingScriptFile.value?.name,
    })
    return
  }
  goSandbox()
}

function onBannerCta(slideId: string) {
  if (slideId === 'wan30') {
    goSandbox()
    return
  }
  if (slideId === 'featured') {
    switchHomePanel?.('examples')
    return
  }
  if (slideId === 'studio') {
    void quickStart('pipeline')
    return
  }
  if (slideId === 'canvas') {
    void quickStart('canvas')
  }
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

function onViewAllSkills() {
  goSandbox()
}

function onOpenSkill(_skill: CreateSkill) {
  goSandbox()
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

function onChipClick(text: string) {
  pendingScriptFile.value = null
  promptText.value = text
}

function clearPendingScriptFile() {
  pendingScriptFile.value = null
}

function selectScriptKind(kind: CanvasScriptSourceKind) {
  if (starting.value) return
  scriptSourceKind.value = kind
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
  <div v-if="!loading" class="home-v2" :class="{ 'is-starting': starting }">
    <HomeBanner :slides="bannerSlides" @cta="onBannerCta" />

    <div class="home-a2-layout">
      <div class="home-hero-center">
        <h1 class="home-hero-h1">
          {{ t('create.home.heroTitle') }} {{ t('create.home.heroHighlight') }}
        </h1>
      </div>

      <div class="glowing-prompt-frame">
        <div class="prompt-tabs">
          <div class="prompt-tabs-left">
            <button
              type="button"
              class="prompt-tab"
              :class="{ active: promptMode === 'canvas' }"
              @click="promptMode = 'canvas'"
            >
              <NavIcon name="storyboard" />
              <span>{{ t('create.home.tabCanvas') }}</span>
            </button>
            <button
              type="button"
              class="prompt-tab"
              :class="{ active: promptMode === 'sandbox' }"
              @click="promptMode = 'sandbox'"
            >
              <NavIcon name="sparkle" />
              <span>{{ t('create.home.tabSandbox') }}</span>
            </button>
          </div>
          <button
            v-if="promptMode === 'canvas'"
            type="button"
            class="prompt-tab-action"
            @click="onDirectLink"
          >
            {{ t('create.home.directCanvas') }}
          </button>
          <button
            v-else
            type="button"
            class="prompt-tab-action"
            @click="onDirectLink"
          >
            {{ t('create.home.directSandbox') }}
          </button>
        </div>
        <div class="glowing-prompt-inner has-prompt-footer">
          <div class="prompt-row">
            <div
              v-if="promptMode === 'canvas' && pendingScriptFile"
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
              <div
                v-if="promptMode === 'canvas'"
                class="script-composer-toolbar home-prompt-script-toolbar"
              >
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
        <div class="prompt-under">
          <div class="prompt-chips">
            <button
              v-for="chip in promptChips"
              :key="chip.key"
              type="button"
              class="prompt-chip"
              @click="onChipClick(chip.text)"
            >
              {{ chip.text }}
            </button>
          </div>
        </div>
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
                  :src="tapeCoverUrl(index)"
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

      <section v-if="featuredExamples.length" class="home-sec-block">
        <header class="home-sec-header">
          <h2 class="home-sec-title">{{ t('navTitle.examples') }}</h2>
          <button type="button" class="home-sec-action" @click="onViewAllExamples">
            {{ t('create.viewAll') }} →
          </button>
        </header>

        <div class="home-examples-row">
          <button
            v-for="ex in featuredExamples"
            :key="ex.id"
            type="button"
            class="home-ex-card"
            @click="onOpenExample(ex)"
          >
            <img :src="ex.img" :alt="ex.title" />
            <div class="home-ex-overlay">
              <h3 class="home-ex-title">{{ ex.title }}</h3>
              <p class="home-ex-author">{{ ex.author }}</p>
              <div class="home-ex-meta">
                <span>{{ t('create.home.exampleClicks', { n: formatClicks(ex.clicks) }) }}</span>
                <span>{{ t('create.home.exampleUpdated', { date: formatDate(ex.updatedAt) }) }}</span>
              </div>
              <div class="home-ex-tags">
                <span v-for="tag in ex.tags" :key="tag">{{ tag }}</span>
              </div>
            </div>
          </button>
        </div>
      </section>

      <section v-if="skills.length" class="home-sec-block">
        <header class="home-sec-header">
          <h2 class="home-sec-title">{{ t('create.home.skillMatrix') }}</h2>
          <button type="button" class="home-sec-action" @click="onViewAllSkills">
            {{ t('create.skills.viewAll') }} →
          </button>
        </header>

        <div class="skills-tape-six">
          <button
            v-for="skill in skills"
            :key="skill.id"
            type="button"
            class="skill-tile-small"
            :data-tone="skill.tone"
            @click="onOpenSkill(skill)"
          >
            <span class="skill-tile-icon">
              <img :src="skill.cover" :alt="skillTitle(skill.id)" />
            </span>
            <span class="skill-tile-meta">
              <strong>{{ skillTitle(skill.id) }}</strong>
              <em class="skill-tile-stat">{{ skill.usageLabel }}</em>
            </span>
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
