<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { assetsService } from '@/api'
import type { AssetFolder, AssetItem } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 创作工作台 · 资产库 — 顶栏标题 + 横向目录 + 右侧筛选工具 */
type SortOrder = 'desc' | 'asc'
type LockFilter = '' | 'locked' | 'unlocked'
type OpenMenu = null | 'search' | 'sort' | 'filter'

const loading = ref(true)
const folders = ref<AssetFolder[]>([])
const itemsMap = reactive<Record<string, AssetItem[]>>({})
const customFolders = ref<AssetFolder[]>([])

const currentFolder = ref('character')
const query = ref('')
const tagFilter = ref('')
const lockFilter = ref<LockFilter>('')
const sortOrder = ref<SortOrder>('desc')
const multiSelect = ref(false)
const selected = ref<Set<string>>(new Set())
const openMenu = ref<OpenMenu>(null)

const toolsRef = ref<HTMLElement | null>(null)
onClickOutside(toolsRef, () => {
  openMenu.value = null
})

onMounted(async () => {
  const data = await assetsService.getAssets()
  folders.value = data.folders
  Object.assign(itemsMap, data.items)
  loading.value = false
})

const allFolders = computed(() => [...folders.value, ...customFolders.value])

const allTags = computed(() => {
  const tags = new Set<string>()
  Object.values(itemsMap)
    .flat()
    .forEach((a) => a.tags.forEach((t) => tags.add(t)))
  return [...tags]
})

const filteredAssets = computed(() => {
  const q = query.value.trim().toLowerCase()
  const list = (itemsMap[currentFolder.value] ?? []).filter((a) => {
    const matchQ =
      !q || a.name.toLowerCase().includes(q) || a.tags.some((t) => t.toLowerCase().includes(q))
    const matchTag = !tagFilter.value || a.tags.includes(tagFilter.value)
    const matchLock =
      !lockFilter.value ||
      (lockFilter.value === 'locked' && a.locked) ||
      (lockFilter.value === 'unlocked' && !a.locked)
    return matchQ && matchTag && matchLock
  })

  return [...list].sort((a, b) => {
    const cmp = a.name.localeCompare(b.name, 'zh')
    return sortOrder.value === 'asc' ? cmp : -cmp
  })
})

const hasActiveFilter = computed(() => !!tagFilter.value || !!lockFilter.value)

function selectFolder(id: string) {
  currentFolder.value = id
  selected.value.clear()
}

function toggleSelect(id: string) {
  if (selected.value.has(id)) selected.value.delete(id)
  else selected.value.add(id)
}

function toggleMultiSelect() {
  multiSelect.value = !multiSelect.value
  if (!multiSelect.value) selected.value.clear()
  openMenu.value = null
}

function toggleMenu(menu: Exclude<OpenMenu, null>) {
  openMenu.value = openMenu.value === menu ? null : menu
}

function setSort(order: SortOrder) {
  sortOrder.value = order
  openMenu.value = null
}

function setTagFilter(tag: string) {
  tagFilter.value = tag
}

function setLockFilter(value: LockFilter) {
  lockFilter.value = value
}

function addAsset() {
  if (!itemsMap[currentFolder.value]) itemsMap[currentFolder.value] = []
  itemsMap[currentFolder.value].unshift({
    id: `new_${Date.now()}`,
    name: '新建资产',
    img: null,
    tags: [],
    locked: false,
  })
  openMenu.value = null
}

function addFolder() {
  const name = prompt('新建分类名称')
  if (!name?.trim()) return
  const id = `custom_${Date.now()}`
  customFolders.value.push({ id, label: name.trim(), icon: '📂' })
  itemsMap[id] = []
  currentFolder.value = id
}

function batchGenerate() {
  const n = multiSelect.value ? selected.value.size : (itemsMap[currentFolder.value] ?? []).length
  if (multiSelect.value && !selected.value.size) {
    alert('请先多选要生成的资产')
    return
  }
  alert(`已为 ${n} 个资产加入批量生成队列（演示）`)
  openMenu.value = null
}
</script>

<template>
  <div v-if="!loading" class="assets-page">
    <h2 class="assets-heading">资产库</h2>

    <div class="assets-bar">
      <!-- 横向目录 Tabs -->
      <div class="assets-tabs">
        <button
          v-for="folder in allFolders"
          :key="folder.id"
          type="button"
          class="assets-tab"
          :class="{ active: currentFolder === folder.id }"
          @click="selectFolder(folder.id)"
        >
          <span class="assets-tab-icon">{{ folder.icon }}</span>
          {{ folder.label }}
        </button>
        <button type="button" class="assets-tab assets-tab-add" title="新建分类" @click="addFolder">
          +
        </button>
      </div>

      <!-- 右侧操作：新增 + 图标工具 -->
      <div ref="toolsRef" class="assets-tools">
        <button type="button" class="asset-btn primary assets-add-btn" @click="addAsset">
          <NavIcon name="plus" />
          新增
        </button>

        <div class="assets-tool-group">
          <!-- 搜索 -->
          <div class="assets-tool-wrap">
            <button
              type="button"
              class="assets-icon-btn"
              :class="{ active: openMenu === 'search' || !!query }"
              title="搜索"
              @click="toggleMenu('search')"
            >
              <NavIcon name="search" />
            </button>
            <div v-if="openMenu === 'search'" class="assets-pop assets-pop-search">
              <input
                v-model="query"
                type="text"
                class="asset-search"
                placeholder="输入资产关键字"
                autofocus
              />
            </div>
          </div>

          <!-- 排序 -->
          <div class="assets-tool-wrap">
            <button
              type="button"
              class="assets-icon-btn"
              :class="{ active: openMenu === 'sort' }"
              title="排序"
              @click="toggleMenu('sort')"
            >
              <NavIcon name="sort" />
            </button>
            <div v-if="openMenu === 'sort'" class="assets-pop assets-pop-menu">
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: sortOrder === 'desc' }"
                @click="setSort('desc')"
              >
                按名称倒序
                <NavIcon v-if="sortOrder === 'desc'" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: sortOrder === 'asc' }"
                @click="setSort('asc')"
              >
                按名称正序
                <NavIcon v-if="sortOrder === 'asc'" name="check" />
              </button>
            </div>
          </div>

          <!-- 多选 -->
          <button
            type="button"
            class="assets-icon-btn"
            :class="{ active: multiSelect }"
            title="多选"
            @click="toggleMultiSelect"
          >
            <NavIcon name="listCheck" />
          </button>

          <!-- 批量生成 -->
          <button type="button" class="assets-icon-btn" title="批量生成资产图" @click="batchGenerate">
            <NavIcon name="sliders" />
          </button>

          <!-- 筛选 -->
          <div class="assets-tool-wrap">
            <button
              type="button"
              class="assets-icon-btn"
              :class="{ active: openMenu === 'filter' || hasActiveFilter }"
              title="筛选"
              @click="toggleMenu('filter')"
            >
              <NavIcon name="filter" />
            </button>
            <div v-if="openMenu === 'filter'" class="assets-pop assets-pop-filter">
              <p class="assets-pop-group">标签</p>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: !tagFilter }"
                @click="setTagFilter('')"
              >
                全部标签
                <NavIcon v-if="!tagFilter" name="check" />
              </button>
              <button
                v-for="tag in allTags"
                :key="tag"
                type="button"
                class="assets-pop-item"
                :class="{ active: tagFilter === tag }"
                @click="setTagFilter(tag)"
              >
                {{ tag }}
                <NavIcon v-if="tagFilter === tag" name="check" />
              </button>

              <p class="assets-pop-group">锁定状态</p>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: !lockFilter }"
                @click="setLockFilter('')"
              >
                全部状态
                <NavIcon v-if="!lockFilter" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: lockFilter === 'locked' }"
                @click="setLockFilter('locked')"
              >
                已锁定
                <NavIcon v-if="lockFilter === 'locked'" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: lockFilter === 'unlocked' }"
                @click="setLockFilter('unlocked')"
              >
                未锁定
                <NavIcon v-if="lockFilter === 'unlocked'" name="check" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 资产网格 -->
    <div class="asset-grid" :class="{ 'multi-select': multiSelect }">
      <template v-if="filteredAssets.length">
        <div
          v-for="asset in filteredAssets"
          :key="asset.id"
          class="asset-card"
          :class="{ selected: selected.has(asset.id) }"
          @click="multiSelect ? toggleSelect(asset.id) : undefined"
        >
          <div class="asset-check">{{ selected.has(asset.id) ? '✓' : '' }}</div>
          <div v-if="asset.locked" class="lock">🔒</div>
          <div class="asset-thumb">
            <img v-if="asset.img" :src="asset.img" :alt="asset.name" />
            <div v-else class="asset-placeholder">
              <span class="ph-icon">🖼</span>
              点击上传 / 创作设定图
            </div>
          </div>
          <div class="info">
            <h4>{{ asset.name }}</h4>
            <p>{{ asset.locked ? '一致性已锁定' : '待完善设定' }}</p>
            <div v-if="asset.tags.length" class="tags-row">
              <span v-for="tag in asset.tags" :key="tag">{{ tag }}</span>
            </div>
          </div>
        </div>
      </template>
      <div v-else class="assets-empty">没有找到匹配的资产</div>
    </div>
  </div>
</template>
