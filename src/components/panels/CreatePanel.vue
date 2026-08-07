<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { createService, projectsService } from '@/api'
import type { CreateCard } from '@/types'

/** 创作首页面板 — Hero + 创作入口卡片（与项目库同源） */
const { t } = useI18n()
const loading = ref(true)
const hero = ref({
  title: '',
  highlight: '',
  tagline: '',
  descriptions: [] as string[],
})
const cards = ref<CreateCard[]>([])

onMounted(async () => {
  const [page, projects] = await Promise.all([
    createService.getCreatePage(),
    projectsService.getProjects(),
  ])
  hero.value = page.hero
  cards.value = page.cards.map((card) => {
    if (card.variant !== 'space') return card
    const preview = projects
      .filter((p) => p.status !== 'archived')
      .sort((a, b) => {
        if (a.pinned && !b.pinned) return -1
        if (!a.pinned && b.pinned) return 1
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      })
      .slice(0, 3)
    const activeCount = projects.filter((p) => p.status === 'active').length
    return {
      ...card,
      projects: preview.map((p, i) => ({
        name: p.untitled || !p.name.trim() ? t('projects.untitledLabel') : p.name,
        active: i === 0,
      })),
      activeCount,
    }
  })
  loading.value = false
})

const spaceActiveLabel = computed(() => {
  const space = cards.value.find((c) => c.variant === 'space')
  const n = space?.activeCount ?? 0
  return t('create.spaceActiveCount', { n })
})

/** 卡片 variant 映射到 CSS 类名 */
function cardClass(variant: string) {
  return {
    'card-start': variant === 'start',
    'card-free': variant === 'free',
    'card-canvas': variant === 'canvas',
    'card-space': variant === 'space',
  }
}

/** 开始创作 / 画布创作 / 创作空间 → 同一项目库；mode 仅预填新建默认模式 */
function onCardClick(card: CreateCard) {
  if (card.variant === 'start') {
    window.open('/studio?mode=pipeline', '_blank')
    return
  }
  if (card.variant === 'free') {
    window.open('/studio/free', '_blank')
    return
  }
  if (card.variant === 'canvas') {
    window.open('/studio?mode=canvas', '_blank')
    return
  }
  if (card.variant === 'space') {
    window.open('/studio', '_blank')
  }
}
</script>

<template>
  <div v-if="!loading" class="home-page">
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
        :class="cardClass(card.variant)"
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

          <div v-else-if="card.variant === 'space'" class="card-visual">
            <template v-for="proj in card.projects" :key="proj.name">
              <span :class="proj.active ? 'space-active' : ''">› {{ proj.name }}</span><br />
            </template>
            <span class="space-count">{{ spaceActiveLabel }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
