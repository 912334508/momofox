<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { communityService, profileService } from '@/api'
import { formatDate, formatLikes } from '@/utils/format'
import type { CommunityItem, CommunitySort } from '@/types'

/** 社区面板 — 作品瀑布流 + 筛选/搜索/发布 */
const { t } = useI18n()

const loading = ref(true)
const posts = ref<CommunityItem[]>([])
const sort = ref<CommunitySort>('latest')
const query = ref('')
const tagFilter = ref('')
const userAvatar = ref('')

onMounted(async () => {
  const [community, profile] = await Promise.all([
    communityService.getCommunity(),
    profileService.getProfile(),
  ])
  posts.value = community
  userAvatar.value = profile.avatar
  loading.value = false
})

const allTags = computed(() => {
  const tags = new Set<string>()
  posts.value.forEach((c) => c.tags.forEach((tag) => tags.add(tag)))
  return [...tags]
})

const filteredList = computed(() => {
  const q = query.value.trim().toLowerCase()
  return [...posts.value]
    .filter((c) => {
      const matchQ =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.user.toLowerCase().includes(q) ||
        c.tags.some((tag) => tag.toLowerCase().includes(q))
      const matchTag = !tagFilter.value || c.tags.includes(tagFilter.value)
      return matchQ && matchTag
    })
    .sort((a, b) => {
      if (sort.value === 'hot') return b.likes - a.likes
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
})

function thumbAspect(index: number) {
  const ratios = ['16 / 11', '4 / 5', '3 / 4', '16 / 10', '9 / 14']
  return ratios[index % ratios.length]
}

function publish() {
  const title = prompt(t('community.publishPrompt'))
  if (!title?.trim()) return
  posts.value.unshift({
    user: '@导演小陈',
    avatar: userAvatar.value,
    img: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80',
    title: title.trim(),
    likes: 0,
    updatedAt: '2026-07-13',
    tags: [t('community.newTag')],
    type: 'image',
  })
  sort.value = 'latest'
}
</script>

<template>
  <div v-if="!loading" class="home-v2 community-panel">
    <header class="home-sec-header">
      <h2 class="home-sec-title">{{ t('navTitle.community') }}</h2>
    </header>

    <div class="community-toolbar">
      <div class="community-filters">
        <button
          type="button"
          class="community-tab"
          :class="{ active: sort === 'latest' }"
          @click="sort = 'latest'"
        >
          {{ t('community.sortLatest') }}
        </button>
        <button
          type="button"
          class="community-tab"
          :class="{ active: sort === 'hot' }"
          @click="sort = 'hot'"
        >
          {{ t('community.sortHot') }}
        </button>
        <select v-model="tagFilter" class="community-tag-filter">
          <option value="">{{ t('community.selectTag') }}</option>
          <option v-for="tag in allTags" :key="tag" :value="tag">{{ tag }}</option>
        </select>
      </div>
      <div class="community-actions">
        <input
          v-model="query"
          type="text"
          class="community-search"
          :placeholder="t('community.searchPlaceholder')"
        />
        <button type="button" class="asset-btn primary" @click="publish">
          + {{ t('community.publish') }}
        </button>
      </div>
    </div>

    <div v-if="filteredList.length" class="community-masonry">
      <article
        v-for="(item, index) in filteredList"
        :key="item.title + item.updatedAt"
        class="comm-card"
      >
        <div class="comm-thumb" :style="{ aspectRatio: thumbAspect(index) }">
          <img :src="item.img" :alt="item.title" />
          <span class="comm-type">
            {{ item.type === 'video' ? t('community.typeVideo') : t('community.typeImage') }}
          </span>
        </div>
        <div class="body">
          <h4>{{ item.title }}</h4>
          <div class="comm-meta">
            <span>{{ t('community.updated', { date: formatDate(item.updatedAt) }) }}</span>
            <span>♥ {{ formatLikes(item.likes) }}</span>
          </div>
          <div class="user">
            <img class="avatar" :src="item.avatar" alt="" />
            {{ item.user }}
          </div>
          <div class="comm-tags">
            <span v-for="tag in item.tags" :key="tag">{{ tag }}</span>
          </div>
        </div>
      </article>
    </div>
    <div v-else class="community-empty">{{ t('community.empty') }}</div>
  </div>
</template>
