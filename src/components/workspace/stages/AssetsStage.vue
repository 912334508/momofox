<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { episodeAssetService } from '@/api'
import { useEpisodeAssets } from '@/composables/useEpisodeAssets'
import type { EpisodeAssetCategory, EpisodeAssetItem, ProjectTreeNode } from '@/types'
import { createMaterialFromFile } from '@/utils/episodeReferences'
import NavIcon from '@/components/shared/NavIcon.vue'
import AssetDetailModal from '@/components/workspace/stages/AssetDetailModal.vue'

/** 资产阶段 — 角色 / 场景 / 道具 / 参考主体（与分镜编辑双向同步） */
const props = defineProps<{
  episode: ProjectTreeNode
  projectName: string
}>()

const emit = defineEmits<{
  nextStep: []
}>()

const { t } = useI18n()
const { getPack, setPack, upsertMaterial } = useEpisodeAssets()

const loading = ref(false)
const errorMsg = ref('')
const activeTab = ref<EpisodeAssetCategory>('character')
const editingAsset = ref<EpisodeAssetItem | null>(null)
const editorMode = ref<'edit' | 'create'>('edit')
const materialFileInput = ref<HTMLInputElement | null>(null)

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
    id: 'material' as const,
    label: t('episodeAssets.tabMaterial'),
    icon: 'upload',
    createLabel: t('episodeAssets.createMaterial'),
  },
])

const tabCounts = computed(() => {
  const p = pack.value
  return {
    character: p?.characters.length ?? 0,
    scene: p?.scenes.length ?? 0,
    prop: p?.props.length ?? 0,
    material: p?.materials.length ?? 0,
  }
})

const currentItems = computed<EpisodeAssetItem[]>(() => {
  const p = pack.value
  if (!p) return []
  if (activeTab.value === 'character') return p.characters
  if (activeTab.value === 'scene') return p.scenes
  if (activeTab.value === 'prop') return p.props
  return p.materials
})

const createLabel = computed(
  () => TABS.value.find((tab) => tab.id === activeTab.value)?.createLabel ?? '',
)

const placeholderIcon = computed(() => {
  if (activeTab.value === 'scene') return 'landscape'
  if (activeTab.value === 'prop') return 'star'
  if (activeTab.value === 'material') return 'upload'
  return 'user'
})

watch(
  () => props.episode.id,
  () => {
    activeTab.value = 'character'
    editingAsset.value = null
    void ensurePack()
  },
  { immediate: true },
)

async function ensurePack() {
  const id = props.episode.id
  if (getPack(id)) return
  loading.value = true
  errorMsg.value = ''
  try {
    const result = await episodeAssetService.parseFromScript(id)
    setPack(result)
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : t('episodeAssets.parseFailed')
  } finally {
    loading.value = false
  }
}

function formatLooks(item: EpisodeAssetItem): string {
  if (item.category === 'material') {
    if (item.mediaType === 'video') return t('storyboard.mediaVideo')
    if (item.mediaType === 'audio') return t('storyboard.mediaAudio')
    return t('storyboard.mediaImage')
  }
  if (item.lookCount <= 0) return ''
  const unit =
    activeTab.value === 'character'
      ? t('episodeAssets.lookUnitCharacter')
      : t('episodeAssets.lookUnitImage')
  return `${item.lookCount} ${unit}`
}

function openAsset(item: EpisodeAssetItem) {
  editorMode.value = 'edit'
  editingAsset.value = item
}

function openCreate() {
  if (activeTab.value === 'material') {
    materialFileInput.value?.click()
    return
  }
  editorMode.value = 'create'
  editingAsset.value = {
    id: `new_${activeTab.value}_${Date.now()}`,
    name: '',
    category: activeTab.value,
    cover: null,
    lookCount: 0,
    pendingCount: 1,
  }
}

function onMaterialFiles(e: Event) {
  const input = e.target as HTMLInputElement
  const files = input.files
  if (!files?.length) return
  for (const file of Array.from(files)) {
    upsertMaterial(props.episode.id, createMaterialFromFile(file))
  }
  input.value = ''
}

function onAssetCreated(item: EpisodeAssetItem) {
  const p = getPack(props.episode.id)
  if (!p) return
  if (item.category === 'character') p.characters.push(item)
  else if (item.category === 'scene') p.scenes.push(item)
  else if (item.category === 'prop') p.props.push(item)
  else upsertMaterial(props.episode.id, item)
  editingAsset.value = null
}

function goNext() {
  emit('nextStep')
}
</script>

<template>
  <div class="ws-stage ep-assets-stage">
    <input
      ref="materialFileInput"
      class="sb-ref-file"
      type="file"
      accept="image/*,video/*,audio/*"
      multiple
      @change="onMaterialFiles"
    />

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

      <div class="ep-assets-grid">
        <button
          v-for="item in currentItems"
          :key="item.id"
          type="button"
          class="ep-asset-card"
          @click="openAsset(item)"
        >
          <div class="ep-asset-thumb">
            <span v-if="item.badge" class="ep-asset-badge">{{ item.badge }}</span>
            <img v-if="item.cover" :src="item.cover" :alt="item.name" />
            <div v-else class="ep-asset-ph">
              <NavIcon
                :name="
                  item.mediaType === 'video'
                    ? 'produce'
                    : item.mediaType === 'audio'
                      ? 'voice'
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

        <button type="button" class="ep-asset-card ep-asset-create" @click="openCreate">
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

    <AssetDetailModal
      v-if="editingAsset"
      :asset="editingAsset"
      :episode-name="episode.name"
      :mode="editorMode"
      @close="editingAsset = null"
      @created="onAssetCreated"
    />
  </div>
</template>
