<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { createService, projectsService } from '@/api'
import type { CreateCard, CreateSkill, ProjectItem, ProjectMode } from '@/types'
import { formatRelativeTime } from '@/utils/format'

/** 创作首页面板 — Hero + 入口卡片 + 最新项目 + 精选技能 */
const { t, te } = useI18n()
const router = useRouter()
const loading = ref(true)
const starting = ref(false)
const hero = ref({
  title: '',
  highlight: '',
  tagline: '',
  descriptions: [] as string[],
})
const cards = ref<CreateCard[]>([])
const skills = ref<CreateSkill[]>([])
const recentProjects = ref<ProjectItem[]>([])

async function refreshRecent() {
  const projects = await projectsService.getProjects()
  recentProjects.value = projects
    .filter((p) => p.status !== 'archived')
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 11)
}

onMounted(async () => {
  const [page] = await Promise.all([createService.getCreatePage(), refreshRecent()])
  hero.value = page.hero
  cards.value = page.cards
    .filter((card) => card.variant !== 'space')
    .map((card) => card)
  skills.value = page.skills ?? []
  loading.value = false
})

function skillTitle(id: string) {
  const key = `create.skills.items.${id}.title`
  return te(key) ? t(key) : id
}

function skillDescription(id: string) {
  const key = `create.skills.items.${id}.description`
  return te(key) ? t(key) : ''
}

/** 卡片 variant 映射到 CSS 类名 */
function cardClass(variant: string) {
  return {
    'card-start': variant === 'start',
    'card-free': variant === 'free',
    'card-canvas': variant === 'canvas',
  }
}

function displayName(project: ProjectItem) {
  if (project.untitled || !project.name.trim()) return t('projects.untitledLabel')
  return project.name
}

function workViewLabel(project: ProjectItem) {
  return project.mode === 'canvas' ? t('projects.filterCanvas') : t('projects.filterPipeline')
}

function episodeSummary(project: ProjectItem) {
  const n = project.episodeCount ?? 1
  return t('create.episodeCount', { n })
}

/** 默认参数新建未命名项目，并直接进入对应创作页 */
async function quickStart(mode: Extract<ProjectMode, 'pipeline' | 'canvas'>) {
  if (starting.value) return
  starting.value = true
  try {
    const styles = await projectsService.getStyles()
    const style = styles[0]
    const item = await projectsService.createProject({
      untitled: true,
      mode,
      contentSource: 'blank',
      episodeCount: 1,
      persist: mode === 'canvas',
      cover: style?.cover ?? null,
      styleId: style?.id,
      styleLabel: style?.label,
      aspectRatio: '16:9',
      summary: t('projects.summaryFallback', {
        style: style?.label ?? t('projects.defaultStyle'),
        aspect: '16:9',
      }),
      tags: style?.label ? [style.label] : [],
      stageLabel: mode === 'canvas' ? t('projects.stageCanvas') : t('projects.stageScript'),
    })
    if (mode === 'canvas') await refreshRecent()
    if (mode === 'canvas') {
      const episodeId = await projectsService.getActiveEpisodeId(item.id)
      await router.push({
        name: 'canvas',
        query: { projectId: item.id, episodeId, origin: 'home' },
      })
      return
    }
    await router.push({
      name: 'project-workspace',
      params: { id: item.id },
      query: { origin: 'home' },
    })
  } finally {
    starting.value = false
  }
}

function onCardClick(card: CreateCard) {
  if (card.variant === 'start') {
    void quickStart('pipeline')
    return
  }
  if (card.variant === 'canvas') {
    void quickStart('canvas')
    return
  }
  if (card.variant === 'free') {
    void router.push({ name: 'free-create' })
  }
}

function onViewAll() {
  void router.push({ name: 'studio' })
}

function onViewAllSkills() {
  void router.push({ name: 'free-create' })
}

function onOpenSkill(_skill: CreateSkill) {
  void router.push({ name: 'free-create' })
}

function onNewProject() {
  void router.push({ name: 'studio', query: { create: '1' } })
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

const showEmptyHint = computed(() => recentProjects.value.length === 0)
</script>

<template>
  <div v-if="!loading" class="home-page" :class="{ 'is-starting': starting }">
    <div class="home-hero">
      <h1>
        {{ hero.title }}<br /><span>{{ hero.highlight }}</span>
      </h1>
      <p class="home-tagline">{{ hero.tagline }}</p>
      <p v-for="(desc, i) in hero.descriptions" :key="i" class="home-desc">{{ desc }}</p>
    </div>

    <div class="home-cards">
      <div
        v-for="card in cards"
        :key="card.id"
        class="create-card"
        :class="[cardClass(card.variant), { disabled: starting }]"
        @click="onCardClick(card)"
      >
        <span class="card-badge">
          <span class="dot" :class="card.badge.dot" />
          {{ card.badge.text }}
        </span>
        <div class="card-body">
          <div class="card-text">
            <h3>{{ card.title }}</h3>
            <p>{{ card.description }}</p>
          </div>

          <div v-if="card.images" class="card-visual">
            <img
              v-for="(img, idx) in card.images"
              :key="idx"
              :class="`v${idx + 1}`"
              :src="img"
              :alt="card.title"
            />
          </div>
        </div>
      </div>
    </div>

    <section class="home-projects" aria-labelledby="home-projects-title">
      <header class="home-projects-head">
        <h2 id="home-projects-title">{{ t('create.myProjects') }}</h2>
        <button type="button" class="home-projects-all" @click="onViewAll">
          {{ t('create.viewAll') }}
        </button>
      </header>

      <div class="home-projects-grid">
        <button type="button" class="home-project-tile home-project-new" @click="onNewProject">
          <span class="home-project-plus" aria-hidden="true">+</span>
          <span class="home-project-name">{{ t('create.newProjectTile') }}</span>
        </button>

        <button
          v-for="project in recentProjects"
          :key="project.id"
          type="button"
          class="home-project-tile"
          @click="onOpenProject(project)"
        >
          <div class="home-project-cover">
            <img v-if="project.cover" :src="project.cover" :alt="displayName(project)" />
            <span v-else class="home-project-cover-empty">{{ t('projects.noCover') }}</span>
            <span class="home-project-view">{{ workViewLabel(project) }}</span>
          </div>
          <div class="home-project-meta">
            <span class="home-project-name">{{ displayName(project) }}</span>
            <span class="home-project-sub">
              {{ episodeSummary(project) }} · {{ formatRelativeTime(project.updatedAt) }}
            </span>
          </div>
        </button>
      </div>

      <p v-if="showEmptyHint" class="home-projects-hint">{{ t('create.noProjectsHint') }}</p>
    </section>

    <section
      v-if="skills.length"
      class="home-skills"
      aria-labelledby="home-skills-title"
    >
      <header class="home-skills-head">
        <h2 id="home-skills-title">{{ t('create.skills.title') }}</h2>
        <button type="button" class="home-skills-all" @click="onViewAllSkills">
          {{ t('create.skills.viewAll') }}
          <span aria-hidden="true"> ›</span>
        </button>
      </header>

      <div class="home-skills-grid">
        <article
          v-for="skill in skills"
          :key="skill.id"
          class="home-skill-card"
          :class="`tone-${skill.tone}`"
        >
          <div class="home-skill-body">
            <div class="home-skill-main">
              <span class="home-skill-bolt" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none">
                  <path
                    d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
              <h3 class="home-skill-title">{{ skillTitle(skill.id) }}</h3>
              <p class="home-skill-author">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" aria-hidden="true">
                  <circle cx="12" cy="8" r="3.2" stroke="currentColor" stroke-width="1.5" />
                  <path
                    d="M5.5 19c1.2-3 3.5-4.5 6.5-4.5s5.3 1.5 6.5 4.5"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                  />
                </svg>
                {{ t('create.skills.author') }}
              </p>
              <p class="home-skill-desc">{{ skillDescription(skill.id) }}</p>
            </div>
            <div class="home-skill-cover">
              <img :src="skill.cover" :alt="skillTitle(skill.id)" />
            </div>
          </div>
          <div class="home-skill-foot">
            <p class="home-skill-usage">
              {{ t('create.skills.usageCount') }}
              <span class="home-skill-usage-icon" aria-hidden="true">⚡</span>
              {{ skill.usageLabel }}
            </p>
            <button
              type="button"
              class="home-skill-use"
              @click="onOpenSkill(skill)"
            >
              {{ t('create.skills.use') }}
            </button>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>
