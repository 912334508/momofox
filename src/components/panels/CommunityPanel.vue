<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { communityService, profileService } from '@/api'
import { formatDate, formatLikes } from '@/utils/format'
import type { CommunityItem, CommunitySort } from '@/types'

/** 社区面板 — 作品瀑布流 + 筛选/搜索/发布 */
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

/** 所有社区标签 */
const allTags = computed(() => {
  const tags = new Set<string>()
  posts.value.forEach((c) => c.tags.forEach((t) => tags.add(t)))
  return [...tags]
})

/** 过滤 + 排序后的作品列表 */
const filteredList = computed(() => {
  const q = query.value.trim().toLowerCase()
  return [...posts.value]
    .filter((c) => {
      const matchQ =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.user.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      const matchTag = !tagFilter.value || c.tags.includes(tagFilter.value)
      return matchQ && matchTag
    })
    .sort((a, b) => {
      if (sort.value === 'hot') return b.likes - a.likes
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
})

/** 发布新作品（演示） */
function publish() {
  const title = prompt('作品标题')
  if (!title?.trim()) return
  posts.value.unshift({
    user: '@导演小陈',
    avatar: userAvatar.value,
    img: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80',
    title: title.trim(),
    likes: 0,
    updatedAt: '2026-07-13',
    tags: ['新作'],
    type: 'image',
  })
  sort.value = 'latest'
}
</script>

<template>
  <div v-if="!loading">
    <div class="community-toolbar">
      <div class="community-filters">
        <div class="community-tab" :class="{ active: sort === 'latest' }" @click="sort = 'latest'">最新</div>
        <div class="community-tab" :class="{ active: sort === 'hot' }" @click="sort = 'hot'">热度</div>
        <select v-model="tagFilter" class="community-tag-filter">
          <option value="">选择标签</option>
          <option v-for="tag in allTags" :key="tag" :value="tag">{{ tag }}</option>
        </select>
      </div>
      <div class="community-actions">
        <input v-model="query" type="text" class="community-search" placeholder="搜索作品..." />
        <button type="button" class="asset-btn primary" @click="publish">+ 发布</button>
      </div>
    </div>

    <div class="community-row">
      <template v-if="filteredList.length">
        <div v-for="item in filteredList" :key="item.title + item.updatedAt" class="comm-card">
          <div class="comm-thumb">
            <img :src="item.img" :alt="item.title" />
            <span class="comm-type">{{ item.type === 'video' ? '视频' : '图文' }}</span>
          </div>
          <div class="body">
            <h4>{{ item.title }}</h4>
            <div class="comm-meta">
              <span>更新 {{ formatDate(item.updatedAt) }}</span>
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
        </div>
      </template>
      <div v-else class="community-empty">没有找到匹配的作品</div>
    </div>
  </div>
</template>
