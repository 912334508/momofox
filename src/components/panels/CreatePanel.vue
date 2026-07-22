<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { createService } from '@/api'
import type { CreateCard } from '@/types'

/** 创作首页面板 — Hero + 创作入口卡片 */
const loading = ref(true)
const hero = ref({
  title: '',
  highlight: '',
  tagline: '',
  descriptions: [] as string[],
})
const cards = ref<CreateCard[]>([])

onMounted(async () => {
  const data = await createService.getCreatePage()
  hero.value = data.hero
  cards.value = data.cards
  loading.value = false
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

function onCardClick(card: CreateCard) {
  if (card.variant === 'start') {
    window.open('/studio', '_blank')
    return
  }
  if (card.variant === 'free') {
    window.open('/studio/free', '_blank')
    return
  }
  if (card.variant === 'canvas') {
    window.open('/studio/canvas', '_blank')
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

          <!-- 图片堆叠视觉 -->
          <div v-if="card.images" class="card-visual">
            <img
              v-for="(img, idx) in card.images"
              :key="idx"
              :class="`v${idx + 1}`"
              :src="img"
              :alt="card.title"
            />
          </div>

          <!-- 创作空间：项目列表 -->
          <div v-else-if="card.projects" class="card-visual">
            <template v-for="proj in card.projects" :key="proj.name">
              <span :class="proj.active ? 'space-active' : ''">› {{ proj.name }}</span><br />
            </template>
            <span class="space-count">{{ card.activeCount }} 个活跃项目</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
