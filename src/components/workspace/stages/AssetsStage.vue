<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useEpisodeAssets } from '@/composables/useEpisodeAssets'
import type {
  EpisodeAssetCategory,
  EpisodeAssetItem,
  EpisodeAssetTabId,
  EpisodeOtherAssetKind,
  ProjectTreeNode,
} from '@/types'
import {
  createEpisodeAssetNode,
  ensureEpisodeAssetsDecomposed,
  episodeCanvasRoute,
  loadEpisodeAssetPack,
  seedEpisodeScriptFromAnalysis,
} from '@/canvas/projectCanvasAdapter'
import { readNavOrigin } from '@/utils/navOrigin'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 资产阶段 — 列表投影自剧集画布；其他资产 = 图片/音频/视频 */
const props = defineProps<{
  episode: ProjectTreeNode
  projectName: string
  projectId: string
}>()

const emit = defineEmits<{
  nextStep: []
}>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { getPack, setPack } = useEpisodeAssets()

const loading = ref(false)
const errorMsg = ref('')
const activeTab = ref<EpisodeAssetTabId>('character')
const otherSubTab = ref<EpisodeOtherAssetKind>('image')
const openingCanvas = ref(false)

const canvasKey = computed(() => ({
  projectId: props.projectId,
  episodeId: props.episode.id,
}))

const pack = computed(() => getPack(props.episode.id))

const TABS = computed(() => [
  {
    id: 'character' as const,
    label: t('episodeAssets.tabCharacter'),
    icon: 'user',
    createLabel: t('episodeAssets.createCharacter'),
  },
  {
    id: 'scene' as const,
    label: t('episodeAssets.tabScene'),
    icon: 'landscape',
    createLabel: t('episodeAssets.createScene'),
  },
  {
    id: 'prop' as const,
    label: t('episodeAssets.tabProp'),
    icon: 'star',
    createLabel: t('episodeAssets.createProp'),
  },
  {
    id: 'other' as const,
    label: t('episodeAssets.tabOther'),
    icon: 'layers',
    createLabel: t('episodeAssets.createOther'),
  },
])

const OTHER_SUB_TABS = computed(() => [
  {
    id: 'image' as const,
    label: t('episodeAssets.subImage'),
    icon: 'imageFrame',
    createLabel: t('episodeAssets.createImage'),
  },
  {
    id: 'audio' as const,
    label: t('episodeAssets.subAudio'),
    icon: 'waveform',
    createLabel: t('episodeAssets.createAudio'),
  },
  {
    id: 'video' as const,
    label: t('episodeAssets.subVideo'),
    icon: 'videoPlay',
    createLabel: t('episodeAssets.createVideo'),
  },
])

const tabCounts = computed(() => {
  const p = pack.value
  const other =
    (p?.images.length ?? 0) + (p?.audios.length ?? 0) + (p?.videos.length ?? 0)
  return {
    character: p?.characters.length ?? 0,
    scene: p?.scenes.length ?? 0,
    prop: p?.props.length ?? 0,
    other,
  }
})

const otherSubCounts = computed(() => ({
  image: pack.value?.images.length ?? 0,
  audio: pack.value?.audios.length ?? 0,
  video: pack.value?.videos.length ?? 0,
}))

const currentItems = computed<EpisodeAssetItem[]>(() => {
  const p = pack.value
  if (!p) return []
  if (activeTab.value === 'character') return p.characters
  if (activeTab.value === 'scene') return p.scenes
  if (activeTab.value === 'prop') return p.props
  if (otherSubTab.value === 'audio') return p.audios
  if (otherSubTab.value === 'video') return p.videos
  return p.images
})

const createLabel = computed(() => {
  if (activeTab.value === 'other') {
    return (
      OTHER_SUB_TABS.value.find((tab) => tab.id === otherSubTab.value)?.createLabel ??
      t('episodeAssets.createOther')
    )
  }
  return TABS.value.find((tab) => tab.id === activeTab.value)?.createLabel ?? ''
})

const placeholderIcon = computed(() => {
  if (activeTab.value === 'scene') return 'landscape'
  if (activeTab.value === 'prop') return 'star'
  if (activeTab.value === 'other') {
    if (otherSubTab.value === 'video') return 'videoPlay'
    if (otherSubTab.value === 'audio') return 'waveform'
    return 'imageFrame'
  }
  return 'user'
})

watch(
  () => [props.episode.id, props.projectId] as const,
  () => {
    activeTab.value = 'character'
    otherSubTab.value = 'image'
    void ensurePack()
  },
  { immediate: true },
)

async function ensurePack() {
  loading.value = true
  errorMsg.value = ''
  try {
    await seedEpisodeScriptFromAnalysis(canvasKey.value, { title: props.projectName })
    let next = await loadEpisodeAssetPack(canvasKey.value)
    const assetCount =
      next.characters.length +
      next.scenes.length +
      next.props.length +
      next.images.length +
      next.audios.length +
      next.videos.length
    if (assetCount === 0) {
      next = await ensureEpisodeAssetsDecomposed(canvasKey.value, {
        title: props.projectName,
      })
    }
    setPack(next)
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : t('episodeAssets.parseFailed')
  } finally {
    loading.value = false
  }
}

function formatLooks(item: EpisodeAssetItem): string {
  if (item.category === 'image' || item.category === 'audio' || item.category === 'video') {
    if (item.category === 'video' || item.mediaType === 'video') return t('storyboard.mediaVideo')
    if (item.category === 'audio' || item.mediaType === 'audio') return t('storyboard.mediaAudio')
    return t('storyboard.mediaImage')
  }
  if (item.lookCount <= 0) return ''
  const unit =
    activeTab.value === 'character'
      ? t('episodeAssets.lookUnitCharacter')
      : t('episodeAssets.lookUnitImage')
  return `${item.lookCount} ${unit}`
}

function createCategory(): EpisodeAssetCategory {
  if (activeTab.value === 'other') return otherSubTab.value
  return activeTab.value
}

async function openAsset(item: EpisodeAssetItem) {
  if (openingCanvas.value) return
  openingCanvas.value = true
  try {
    await router.push(
      episodeCanvasRoute(canvasKey.value, {
        nodeId: item.id,
        from: 'assets',
        origin: readNavOrigin(route.query),
      }),
    )
  } finally {
    openingCanvas.value = false
  }
}

async function openCreate() {
  if (openingCanvas.value) return
  openingCanvas.value = true
  try {
    const nodeId = await createEpisodeAssetNode(canvasKey.value, createCategory())
    await router.push(
      episodeCanvasRoute(canvasKey.value, {
        nodeId,
        from: 'assets',
        origin: readNavOrigin(route.query),
      }),
    )
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : t('episodeAssets.parseFailed')
  } finally {
    openingCanvas.value = false
  }
}

function goNext() {
  emit('nextStep')
}
</script>

<template>
  <div class="ws-stage ep-assets-stage">
    <Teleport v-if="pack && !loading" to="#ws-flow-actions">
      <button type="button" class="asset-btn primary script-next-btn" @click="goNext">
        {{ t('episodeAssets.confirmNext') }}
      </button>
    </Teleport>

    <div v-if="loading" class="ep-assets-loading">
      <div class="ep-assets-spinner" />
      <p>{{ t('episodeAssets.parsing') }}</p>
    </div>

    <div v-else-if="errorMsg" class="ep-assets-loading">
      <p class="script-error">{{ errorMsg }}</p>
      <button type="button" class="asset-btn primary" @click="ensurePack">
        {{ t('episodeAssets.retry') }}
      </button>
    </div>

    <template v-else-if="pack">
      <nav class="ep-assets-tabs" :aria-label="t('episodeAssets.tabsAria')">
        <button
          v-for="tab in TABS"
          :key="tab.id"
          type="button"
          class="ep-assets-tab"
          :class="{ active: activeTab === tab.id }"
          @click="activeTab = tab.id"
        >
          <NavIcon :name="tab.icon" />
          <span>{{ tab.label }}</span>
          <span class="ep-assets-count">{{ tabCounts[tab.id] }}</span>
        </button>
      </nav>

      <nav
        v-if="activeTab === 'other'"
        class="ep-assets-subtabs"
        :aria-label="t('episodeAssets.otherTabsAria')"
      >
        <button
          v-for="sub in OTHER_SUB_TABS"
          :key="sub.id"
          type="button"
          class="ep-assets-subtab"
          :class="{ active: otherSubTab === sub.id }"
          @click="otherSubTab = sub.id"
        >
          <NavIcon :name="sub.icon" />
          <span>{{ sub.label }}</span>
          <span class="ep-assets-count">{{ otherSubCounts[sub.id] }}</span>
        </button>
      </nav>

      <div class="ep-assets-grid">
        <button
          v-for="item in currentItems"
          :key="item.id"
          type="button"
          class="ep-asset-card"
          :disabled="openingCanvas"
          @click="openAsset(item)"
        >
          <div class="ep-asset-thumb">
            <span v-if="item.badge" class="ep-asset-badge">{{ item.badge }}</span>
            <img v-if="item.cover" :src="item.cover" :alt="item.name" />
            <div v-else class="ep-asset-ph">
              <NavIcon
                :name="
                  item.category === 'video' || item.mediaType === 'video'
                    ? 'videoPlay'
                    : item.category === 'audio' || item.mediaType === 'audio'
                      ? 'waveform'
                      : item.category === 'image'
                        ? 'imageFrame'
                        : placeholderIcon
                "
              />
            </div>
          </div>
          <div class="ep-asset-info">
            <h3>{{ item.name }}</h3>
            <p class="ep-asset-meta">
              <template v-if="formatLooks(item)">
                <span>{{ formatLooks(item) }}</span>
                <span v-if="item.pendingCount > 0"> · </span>
              </template>
              <span v-if="item.pendingCount > 0" class="ep-asset-pending">
                {{ t('episodeAssets.pending', { n: item.pendingCount }) }}
              </span>
            </p>
          </div>
        </button>

        <button
          type="button"
          class="ep-asset-card ep-asset-create"
          :disabled="openingCanvas"
          @click="openCreate"
        >
          <div class="ep-asset-thumb ep-asset-thumb-create">
            <span class="ep-asset-plus">
              <NavIcon name="plus" />
            </span>
          </div>
          <div class="ep-asset-info">
            <h3>{{ createLabel }}</h3>
          </div>
        </button>
      </div>
    </template>
  </div>
</template>
