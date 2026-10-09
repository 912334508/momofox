<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { examplesService, projectsService } from '@/api'
import { ensureEpisodeCanvas } from '@/canvas/projectCanvasAdapter'
import NavIcon from '@/components/shared/NavIcon.vue'
import type { ExampleCategory, ExampleItem } from '@/types'

/** 示例瀑布流 — 分类 TAB + 搜索 + 创作过程入口 */
const { t } = useI18n()
const router = useRouter()

const loading = ref(true)
const entering = ref(false)
const examples = ref<ExampleItem[]>([])
const activeCategory = ref<ExampleCategory>('shortDrama')
const query = ref('')

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=80&q=80'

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

onMounted(async () => {
  examples.value = await examplesService.getExamples()
  loading.value = false
})

const filteredList = computed(() => {
  const q = query.value.trim().toLowerCase()
  let list = [...examples.value]

  if (activeCategory.value === 'hot') {
    list = list.sort((a, b) => b.clicks - a.clicks)
  } else {
    list = list.filter((item) => item.category === activeCategory.value)
  }

  if (!q) return list
  return list.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.author.toLowerCase().includes(q) ||
      item.tags.some((tag) => tag.toLowerCase().includes(q)),
  )
})

function exampleMediaType(ex: ExampleItem): 'video' | 'image' {
  const slide = ex.slides?.[0]
  return slide?.type === 'video' ? 'video' : 'image'
}

function thumbAspect(ex: ExampleItem, index: number) {
  if (ex.aspectRatio) return ex.aspectRatio
  const ratios = ['3 / 4', '4 / 5', '16 / 11', '9 / 14', '1 / 1', '3 / 5', '16 / 10']
  let hash = 0
  for (let i = 0; i < ex.id.length; i++) hash = (hash + ex.id.charCodeAt(i) * (i + 1)) % 97
  return ratios[(hash + index) % ratios.length]
}

/** 查看创作过程 → 新建画布项目并进入画布 */
async function onViewProcess(ex: ExampleItem) {
  if (entering.value) return
  entering.value = true
  try {
    const styles = await projectsService.getStyles()
    const style = styles[0]
    const item = await projectsService.createProject({
      name: ex.title,
      mode: 'canvas',
      contentSource: 'blank',
      episodeCount: 1,
      persist: true,
      cover: ex.img || style?.cover || null,
      styleId: style?.id,
      styleLabel: style?.label,
      aspectRatio: '16:9',
      summary: t('projects.summaryFallback', {
        style: style?.label ?? t('projects.defaultStyle'),
        aspect: '16:9',
      }),
      tags: ex.tags.length ? ex.tags.slice(0, 3) : style?.label ? [style.label] : [],
      stageLabel: t('projects.stageCanvas'),
    })
    const episodeId = await projectsService.getActiveEpisodeId(item.id)
    const { scriptNode } = await ensureEpisodeCanvas(
      { projectId: item.id, episodeId },
      { title: ex.title },
    )
    await router.push({
      name: 'canvas',
      query: {
        projectId: item.id,
        episodeId,
        origin: 'home',
        ...(scriptNode?.id ? { nodeId: scriptNode.id } : {}),
      },
    })
  } finally {
    entering.value = false
  }
}
</script>

<template>
  <div v-if="!loading" class="home-v2 examples-gallery">
    <div class="ex-gallery-toolbar">
      <nav class="ex-gallery-tabs" :aria-label="t('examples.categoriesLabel')">
        <button
          v-for="cat in CATEGORY_ORDER"
          :key="cat"
          type="button"
          class="ex-gallery-tab"
          :class="{ active: activeCategory === cat }"
          @click="activeCategory = cat"
        >
          <span v-if="cat === 'hot'" class="ex-gallery-tab-fire" aria-hidden="true">🔥</span>
          {{ t(`examples.categories.${cat}`) }}
        </button>
      </nav>

      <label class="ex-gallery-search">
        <NavIcon name="search" class="ex-gallery-search-icon" />
        <input
          v-model="query"
          type="search"
          class="ex-gallery-search-input"
          :placeholder="t('examples.searchPlaceholder')"
          :aria-label="t('examples.searchPlaceholder')"
        />
      </label>
    </div>

    <div v-if="filteredList.length" class="ex-gallery-masonry">
      <article
        v-for="(item, index) in filteredList"
        :key="item.id"
        class="ex-gallery-card"
      >
        <div class="ex-gallery-thumb" :style="{ aspectRatio: thumbAspect(item, index) }">
          <img :src="item.img" :alt="item.title" loading="lazy" />
          <span class="ex-gallery-media-badge">
            {{
              exampleMediaType(item) === 'video'
                ? t('examples.mediaVideo')
                : t('examples.mediaImage')
            }}
          </span>
          <button
            type="button"
            class="ex-gallery-process"
            :disabled="entering"
            @click.stop="onViewProcess(item)"
          >
            <NavIcon name="camera" />
            <span>{{ t('examples.viewCreativeProcess') }}</span>
          </button>
        </div>
        <div class="ex-gallery-body">
          <h3 class="ex-gallery-title">{{ item.title }}</h3>
          <div class="ex-gallery-meta">
            <img
              class="ex-gallery-avatar"
              :src="item.authorAvatar || DEFAULT_AVATAR"
              :alt="item.author"
            />
            <span class="ex-gallery-author">{{ item.author }}</span>
          </div>
        </div>
      </article>
    </div>
    <div v-else class="ex-gallery-empty">{{ t('examples.empty') }}</div>
  </div>
</template>
