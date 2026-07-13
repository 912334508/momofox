<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { assetsService } from '@/api'
import type { AssetFolder, AssetItem } from '@/types'

/** 资产库面板 — 目录树 + 搜索/标签/多选/批量操作 */
const loading = ref(true)
const folders = ref<AssetFolder[]>([])
const itemsMap = reactive<Record<string, AssetItem[]>>({})
const customFolders = ref<AssetFolder[]>([])

const currentFolder = ref('character')
const query = ref('')
const tagFilter = ref('')
const multiSelect = ref(false)
const selected = ref<Set<string>>(new Set())

onMounted(async () => {
  const data = await assetsService.getAssets()
  folders.value = data.folders
  Object.assign(itemsMap, data.items)
  loading.value = false
})

/** 合并默认 + 自定义文件夹 */
const allFolders = computed(() => [...folders.value, ...customFolders.value])

/** 当前文件夹标题 */
const folderTitle = computed(
  () => allFolders.value.find((f) => f.id === currentFolder.value)?.label ?? '资产',
)

/** 所有标签（用于下拉筛选） */
const allTags = computed(() => {
  const tags = new Set<string>()
  Object.values(itemsMap)
    .flat()
    .forEach((a) => a.tags.forEach((t) => tags.add(t)))
  return [...tags]
})

/** 过滤后的资产列表 */
const filteredAssets = computed(() => {
  const q = query.value.trim().toLowerCase()
  return (itemsMap[currentFolder.value] ?? []).filter((a) => {
    const matchQ = !q || a.name.toLowerCase().includes(q) || a.tags.some((t) => t.toLowerCase().includes(q))
    const matchTag = !tagFilter.value || a.tags.includes(tagFilter.value)
    return matchQ && matchTag
  })
})

function getCount(folderId: string) {
  return (itemsMap[folderId] ?? []).length
}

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
}

/** 新建资产 */
function addAsset() {
  if (!itemsMap[currentFolder.value]) itemsMap[currentFolder.value] = []
  itemsMap[currentFolder.value].unshift({
    id: `new_${Date.now()}`,
    name: '新建资产',
    img: null,
    tags: [],
    locked: false,
  })
}

/** 新建文件夹 */
function addFolder() {
  const name = prompt('新建文件夹名称')
  if (!name?.trim()) return
  const id = `custom_${Date.now()}`
  customFolders.value.push({ id, label: name.trim(), icon: '📂' })
  itemsMap[id] = []
  currentFolder.value = id
}

/** 批量生成 */
function batchGenerate() {
  const n = multiSelect.value ? selected.value.size : (itemsMap[currentFolder.value] ?? []).length
  if (multiSelect.value && !selected.value.size) {
    alert('请先多选要生成的资产')
    return
  }
  alert(`已为 ${n} 个资产加入批量生成队列（演示）`)
}
</script>

<template>
  <div v-if="!loading" class="assets-layout">
    <!-- 左侧目录 -->
    <aside class="assets-catalog">
      <div class="assets-catalog-head">
        <span>目录</span>
        <button type="button" class="assets-catalog-add" title="新建文件夹" @click="addFolder">+</button>
      </div>
      <div class="assets-catalog-list">
        <div
          v-for="folder in allFolders"
          :key="folder.id"
          class="assets-catalog-item"
          :class="{ active: currentFolder === folder.id }"
          @click="selectFolder(folder.id)"
        >
          <span class="icon">{{ folder.icon }}</span>
          <span>{{ folder.label }}</span>
          <span class="count">({{ getCount(folder.id) }})</span>
        </div>
      </div>
    </aside>

    <!-- 右侧资产网格 -->
    <div class="assets-main">
      <div class="assets-toolbar">
        <h3 class="assets-title">{{ folderTitle }}</h3>
        <input v-model="query" type="text" class="asset-search" placeholder="输入资产关键字" />
        <select v-model="tagFilter" class="asset-tag-filter">
          <option value="">选择标签</option>
          <option v-for="tag in allTags" :key="tag" :value="tag">{{ tag }}</option>
        </select>
        <button type="button" class="asset-btn" :class="{ active: multiSelect }" @click="toggleMultiSelect">
          多选
        </button>
        <button type="button" class="asset-btn" @click="batchGenerate">批量生成资产图</button>
        <button type="button" class="asset-btn primary" @click="addAsset">+ 新建资产</button>
      </div>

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
  </div>
</template>
