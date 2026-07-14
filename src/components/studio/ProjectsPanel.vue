<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { projectsService } from '@/api'
import type {
  ProjectAspectRatio,
  ProjectItem,
  ProjectMode,
  ProjectSort,
  ProjectStatus,
  ProjectStyleOption,
} from '@/types'
import { formatRelativeTime } from '@/utils/format'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 创作工作台 · 项目库 — 新建居中弹窗 + 列表管理 */

const router = useRouter()

type StatusTab = 'all' | ProjectStatus
type OpenMenu = null | 'search' | 'sort' | 'filter'
type ModeFilter = '' | ProjectMode

const STATUS_TABS: { id: StatusTab; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'active', label: '进行中' },
  { id: 'draft', label: '草稿' },
  { id: 'done', label: '已完成' },
  { id: 'archived', label: '已归档' },
]

const ASPECT_OPTIONS: { id: ProjectAspectRatio; label: string }[] = [
  { id: '16:9', label: '16:9 横屏' },
  { id: '9:16', label: '9:16 竖屏' },
  { id: '1:1', label: '1:1 方形' },
  { id: '4:3', label: '4:3' },
  { id: '3:4', label: '3:4' },
]

const STAGE_TOTAL = 5
const STATUS_LABEL: Record<ProjectStatus, string> = {
  active: '进行中',
  draft: '草稿',
  done: '已完成',
  archived: '已归档',
}

const loading = ref(true)
const projects = ref<ProjectItem[]>([])
const styleOptions = ref<ProjectStyleOption[]>([])

const statusTab = ref<StatusTab>('all')
const query = ref('')
const modeFilter = ref<ModeFilter>('')
const sortBy = ref<ProjectSort>('updated')
const sortAsc = ref(false)
const multiSelect = ref(false)
const selected = ref<Set<string>>(new Set())
const openMenu = ref<OpenMenu>(null)
const cardMenuId = ref<string | null>(null)

const showCreateModal = ref(false)
const styleMenuOpen = ref(false)
const createName = ref('')
const createStyleId = ref('')
const createAspect = ref<ProjectAspectRatio>('16:9')
const createNote = ref('')
const nameInputRef = ref<HTMLInputElement | null>(null)
const styleDropdownRef = ref<HTMLElement | null>(null)

const toolsRef = ref<HTMLElement | null>(null)
const pageRef = ref<HTMLElement | null>(null)
const modalCardRef = ref<HTMLElement | null>(null)

onClickOutside(toolsRef, () => {
  if (openMenu.value) openMenu.value = null
})

onClickOutside(pageRef, () => {
  cardMenuId.value = null
})

onClickOutside(styleDropdownRef, () => {
  styleMenuOpen.value = false
})

onMounted(async () => {
  const [list, styles] = await Promise.all([
    projectsService.getProjects(),
    projectsService.getStyles(),
  ])
  projects.value = list
  styleOptions.value = styles
  createStyleId.value = styles[0]?.id ?? ''
  loading.value = false
})

const selectedStyle = computed(
  () => styleOptions.value.find((s) => s.id === createStyleId.value) ?? styleOptions.value[0],
)

const filteredProjects = computed(() => {
  const q = query.value.trim().toLowerCase()

  const list = projects.value.filter((p) => {
    if (statusTab.value !== 'all' && p.status !== statusTab.value) return false
    if (modeFilter.value && p.mode !== modeFilter.value) return false
    if (
      q &&
      !p.name.toLowerCase().includes(q) &&
      !(p.summary?.toLowerCase().includes(q) ?? false) &&
      !(p.styleLabel?.toLowerCase().includes(q) ?? false) &&
      !(p.note?.toLowerCase().includes(q) ?? false) &&
      !(p.tags?.some((t) => t.toLowerCase().includes(q)) ?? false)
    ) {
      return false
    }
    return true
  })

  return [...list].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1
    if (!a.pinned && b.pinned) return 1

    let cmp = 0
    if (sortBy.value === 'name') cmp = a.name.localeCompare(b.name, 'zh')
    else if (sortBy.value === 'created') {
      cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    } else {
      cmp = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
    }
    return sortAsc.value ? cmp : -cmp
  })
})

const hasActiveFilter = computed(() => !!modeFilter.value)
const canSubmitCreate = computed(() => !!createName.value.trim() && !!createStyleId.value)

function toggleMenu(menu: Exclude<OpenMenu, null>) {
  openMenu.value = openMenu.value === menu ? null : menu
  cardMenuId.value = null
}

function selectTab(id: StatusTab) {
  statusTab.value = id
  selected.value.clear()
}

function toggleMultiSelect() {
  multiSelect.value = !multiSelect.value
  if (!multiSelect.value) selected.value.clear()
  openMenu.value = null
}

function toggleSelect(id: string) {
  if (selected.value.has(id)) selected.value.delete(id)
  else selected.value.add(id)
}

function setSort(by: ProjectSort, asc: boolean) {
  sortBy.value = by
  sortAsc.value = asc
  openMenu.value = null
}

async function openCreate() {
  createName.value = `未命名项目 ${projects.value.length + 1}`
  createStyleId.value = styleOptions.value[0]?.id ?? ''
  createAspect.value = '16:9'
  createNote.value = ''
  styleMenuOpen.value = false
  openMenu.value = null
  cardMenuId.value = null
  showCreateModal.value = true
  await nextTick()
  nameInputRef.value?.focus()
  nameInputRef.value?.select()
}

function closeCreate() {
  showCreateModal.value = false
  styleMenuOpen.value = false
}

function selectStyle(id: string) {
  createStyleId.value = id
  styleMenuOpen.value = false
}

function createProject() {
  if (!canSubmitCreate.value) return
  const style = selectedStyle.value
  const name = createName.value.trim()
  const note = createNote.value.trim()
  const now = new Date().toISOString()
  const item: ProjectItem = {
    id: `p_${Date.now()}`,
    name,
    cover: style?.cover ?? null,
    mode: 'pipeline',
    status: 'draft',
    stage: 'script',
    stageLabel: '剧本',
    stageIndex: 0,
    progress: 0,
    styleId: style?.id,
    styleLabel: style?.label,
    aspectRatio: createAspect.value,
    note: note || undefined,
    summary: note || `${style?.label ?? '默认'} · ${createAspect.value}`,
    tags: style?.label ? [style.label] : [],
    pinned: false,
    updatedAt: now,
    createdAt: now,
  }
  projects.value.unshift(item)
  closeCreate()
  statusTab.value = 'all'
}

function openProject(project: ProjectItem) {
  cardMenuId.value = null
  if (multiSelect.value) {
    toggleSelect(project.id)
    return
  }
  router.push({ name: 'project-workspace', params: { id: project.id } })
}

function duplicateProject(project: ProjectItem) {
  const now = new Date().toISOString()
  projects.value.unshift({
    ...project,
    id: `p_${Date.now()}`,
    name: `${project.name} 副本`,
    status: project.status === 'archived' ? 'draft' : project.status,
    pinned: false,
    updatedAt: now,
    createdAt: now,
  })
  cardMenuId.value = null
}

function archiveProject(project: ProjectItem) {
  project.status = project.status === 'archived' ? 'draft' : 'archived'
  project.updatedAt = new Date().toISOString()
  cardMenuId.value = null
}

function deleteProject(project: ProjectItem) {
  if (!confirm(`确定删除「${project.name}」？此操作不可恢复。`)) return
  projects.value = projects.value.filter((p) => p.id !== project.id)
  selected.value.delete(project.id)
  cardMenuId.value = null
}

function batchDelete() {
  if (!selected.value.size) {
    alert('请先多选要删除的项目')
    return
  }
  if (!confirm(`确定删除选中的 ${selected.value.size} 个项目？`)) return
  projects.value = projects.value.filter((p) => !selected.value.has(p.id))
  selected.value.clear()
  multiSelect.value = false
}

function toggleCardMenu(id: string, e: MouseEvent) {
  e.stopPropagation()
  cardMenuId.value = cardMenuId.value === id ? null : id
  openMenu.value = null
}

function onModalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') closeCreate()
}
</script>

<template>
  <div v-if="!loading" ref="pageRef" class="assets-page projects-page">
    <h2 class="assets-heading">项目库</h2>

    <div class="assets-bar">
      <div class="assets-tabs">
        <button
          v-for="tab in STATUS_TABS"
          :key="tab.id"
          type="button"
          class="assets-tab"
          :class="{ active: statusTab === tab.id }"
          @click="selectTab(tab.id)"
        >
          {{ tab.label }}
        </button>
      </div>

      <div ref="toolsRef" class="assets-tools">
        <button type="button" class="asset-btn primary assets-add-btn" @click="openCreate">
          <NavIcon name="plus" />
          新建
        </button>

        <div class="assets-tool-group">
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
                placeholder="搜索项目名、简介、标签"
                autofocus
              />
            </div>
          </div>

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
                :class="{ active: sortBy === 'updated' && !sortAsc }"
                @click="setSort('updated', false)"
              >
                最近编辑
                <NavIcon v-if="sortBy === 'updated' && !sortAsc" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: sortBy === 'created' && !sortAsc }"
                @click="setSort('created', false)"
              >
                最近创建
                <NavIcon v-if="sortBy === 'created' && !sortAsc" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: sortBy === 'name' && sortAsc }"
                @click="setSort('name', true)"
              >
                名称 A-Z
                <NavIcon v-if="sortBy === 'name' && sortAsc" name="check" />
              </button>
            </div>
          </div>

          <button
            type="button"
            class="assets-icon-btn"
            :class="{ active: multiSelect }"
            title="多选"
            @click="toggleMultiSelect"
          >
            <NavIcon name="listCheck" />
          </button>

          <button
            v-if="multiSelect"
            type="button"
            class="assets-icon-btn"
            title="批量删除"
            @click="batchDelete"
          >
            <NavIcon name="trash" />
          </button>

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
              <p class="assets-pop-group">创作模式</p>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: !modeFilter }"
                @click="modeFilter = ''"
              >
                全部模式
                <NavIcon v-if="!modeFilter" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: modeFilter === 'pipeline' }"
                @click="modeFilter = 'pipeline'"
              >
                全链路
                <NavIcon v-if="modeFilter === 'pipeline'" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: modeFilter === 'free' }"
                @click="modeFilter = 'free'"
              >
                自由创作
                <NavIcon v-if="modeFilter === 'free'" name="check" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="project-grid" :class="{ 'multi-select': multiSelect }">
      <template v-if="filteredProjects.length">
        <article
          v-for="project in filteredProjects"
          :key="project.id"
          class="project-card"
          :class="{ selected: selected.has(project.id) }"
          @click="openProject(project)"
        >
          <div class="asset-check">{{ selected.has(project.id) ? '✓' : '' }}</div>

          <div class="project-cover">
            <img v-if="project.cover" :src="project.cover" :alt="project.name" />
            <div v-else class="project-cover-empty">暂无封面</div>
            <span class="project-status" :data-status="project.status">
              {{ STATUS_LABEL[project.status] }}
            </span>
            <button
              type="button"
              class="project-more"
              title="更多"
              @click="toggleCardMenu(project.id, $event)"
            >
              <NavIcon name="more" />
            </button>
            <div v-if="cardMenuId === project.id" class="assets-pop project-card-menu" @click.stop>
              <button type="button" class="assets-pop-item" @click="openProject(project)">打开</button>
              <button type="button" class="assets-pop-item" @click="duplicateProject(project)">
                复制
                <NavIcon name="copy" />
              </button>
              <button type="button" class="assets-pop-item" @click="archiveProject(project)">
                {{ project.status === 'archived' ? '取消归档' : '归档' }}
              </button>
              <button type="button" class="assets-pop-item danger" @click="deleteProject(project)">
                删除
                <NavIcon name="trash" />
              </button>
            </div>
          </div>

          <div class="project-body">
            <div class="project-title-row">
              <h4>{{ project.name }}</h4>
              <span v-if="project.pinned" class="project-pin">置顶</span>
            </div>
            <p class="project-meta">
              <template v-if="project.styleLabel">{{ project.styleLabel }} · </template>
              <template v-if="project.aspectRatio">{{ project.aspectRatio }} · </template>
              {{ formatRelativeTime(project.updatedAt) }}
            </p>
            <div class="project-stage">
              <div class="project-stage-top">
                <span>{{ project.stageLabel }}</span>
                <span>{{ project.progress }}%</span>
              </div>
              <div class="project-progress">
                <i :style="{ width: `${project.progress}%` }" />
              </div>
              <div class="project-stage-dots">
                <span
                  v-for="i in STAGE_TOTAL"
                  :key="i"
                  :class="{ done: i - 1 <= project.stageIndex }"
                />
              </div>
            </div>
            <p v-if="project.summary" class="project-summary">{{ project.summary }}</p>
          </div>
        </article>
      </template>

      <div v-else class="assets-empty projects-empty">
        <p>没有找到匹配的项目</p>
        <button type="button" class="asset-btn primary" @click="openCreate">新建项目</button>
      </div>
    </div>

    <!-- 新建项目 · 居中弹窗 -->
    <Teleport to="body">
      <div
        v-if="showCreateModal"
        class="project-modal-mask"
        tabindex="-1"
        @keydown="onModalKeydown"
        @click.self="closeCreate"
      >
        <div ref="modalCardRef" class="project-modal" role="dialog" aria-modal="true" aria-labelledby="create-project-title">
          <header class="project-modal-head">
            <h3 id="create-project-title">新建项目</h3>
            <button type="button" class="project-modal-close" title="关闭" @click="closeCreate">×</button>
          </header>

          <div class="project-modal-body">
            <label class="project-form-field">
              <span class="project-form-label">项目名称</span>
              <input
                ref="nameInputRef"
                v-model="createName"
                type="text"
                class="project-form-input"
                placeholder="给项目起个名字"
                maxlength="40"
                @keydown.enter.prevent="createProject"
              />
            </label>

            <div class="project-form-field">
              <span class="project-form-label">风格</span>
              <div ref="styleDropdownRef" class="project-style-select">
                <button
                  type="button"
                  class="project-style-trigger"
                  :class="{ open: styleMenuOpen }"
                  @click="styleMenuOpen = !styleMenuOpen"
                >
                  <img
                    v-if="selectedStyle"
                    class="project-style-thumb"
                    :src="selectedStyle.cover"
                    :alt="selectedStyle.label"
                  />
                  <div class="project-style-text">
                    <strong>{{ selectedStyle?.label ?? '选择风格' }}</strong>
                    <small>{{ selectedStyle?.desc }}</small>
                  </div>
                  <span class="project-style-caret">▾</span>
                </button>
                <div v-if="styleMenuOpen" class="project-style-menu">
                  <button
                    v-for="style in styleOptions"
                    :key="style.id"
                    type="button"
                    class="project-style-option"
                    :class="{ active: createStyleId === style.id }"
                    @click="selectStyle(style.id)"
                  >
                    <img class="project-style-thumb" :src="style.cover" :alt="style.label" />
                    <div class="project-style-text">
                      <strong>{{ style.label }}</strong>
                      <small>{{ style.desc }}</small>
                    </div>
                    <NavIcon v-if="createStyleId === style.id" name="check" />
                  </button>
                </div>
              </div>
            </div>

            <div class="project-form-field">
              <span class="project-form-label">画面比例</span>
              <div class="project-aspect-row">
                <button
                  v-for="opt in ASPECT_OPTIONS"
                  :key="opt.id"
                  type="button"
                  class="project-aspect-btn"
                  :class="{ active: createAspect === opt.id }"
                  @click="createAspect = opt.id"
                >
                  <span class="project-aspect-box" :data-ratio="opt.id.replace(':', '-')" />
                  {{ opt.label }}
                </button>
              </div>
            </div>

            <label class="project-form-field">
              <span class="project-form-label">
                备注
                <em>选填</em>
              </span>
              <textarea
                v-model="createNote"
                class="project-form-textarea"
                rows="3"
                placeholder="一句话说明题材、集数或制作意向"
                maxlength="200"
              />
            </label>
          </div>

          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" @click="closeCreate">取消</button>
            <button
              type="button"
              class="asset-btn primary"
              :disabled="!canSubmitCreate"
              @click="createProject"
            >
              创建项目
            </button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>
