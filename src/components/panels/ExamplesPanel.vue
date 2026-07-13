<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { examplesService } from '@/api'
import { formatClicks, formatDate } from '@/utils/format'
import type { ExampleItem, ExampleSort } from '@/types'

/** 示例面板 — 筛选、搜索、卡片网格 */
const loading = ref(true)
const examples = ref<ExampleItem[]>([])
const sort = ref<ExampleSort>('latest')
const query = ref('')

onMounted(async () => {
  examples.value = await examplesService.getExamples()
  loading.value = false
})

/** 过滤 + 排序后的示例列表 */
const filteredList = computed(() => {
  const q = query.value.trim().toLowerCase()
  return [...examples.value]
    .filter(
      (ex) =>
        !q ||
        ex.title.toLowerCase().includes(q) ||
        ex.author.toLowerCase().includes(q) ||
        ex.tags.some((t) => t.toLowerCase().includes(q)),
    )
    .sort((a, b) => {
      if (sort.value === 'clicks') return b.clicks - a.clicks
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
})
</script>

<template>
  <div v-if="!loading">
    <div class="examples-toolbar">
      <div class="example-filters">
        <div
          class="example-tab"
          :class="{ active: sort === 'latest' }"
          @click="sort = 'latest'"
        >
          最新
        </div>
        <div
          class="example-tab"
          :class="{ active: sort === 'clicks' }"
          @click="sort = 'clicks'"
        >
          点击量
        </div>
      </div>
      <input
        v-model="query"
        type="text"
        class="example-search"
        placeholder="搜索示例名称、作者、标签..."
      />
    </div>

    <div class="examples-row">
      <template v-if="filteredList.length">
        <div v-for="ex in filteredList" :key="ex.title + ex.updatedAt" class="ex-card">
          <img :src="ex.img" :alt="ex.title" />
          <div class="ex-overlay">
            <h4>{{ ex.title }}</h4>
            <p>{{ ex.author }}</p>
            <div class="ex-meta">
              <span>{{ formatClicks(ex.clicks) }} 点击</span>
              <span>更新 {{ formatDate(ex.updatedAt) }}</span>
            </div>
            <div class="ex-tags">
              <span v-for="tag in ex.tags" :key="tag">{{ tag }}</span>
            </div>
          </div>
        </div>
      </template>
      <div v-else class="examples-empty">没有找到匹配的示例</div>
    </div>
  </div>
</template>
