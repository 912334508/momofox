<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { projectsService } from '@/api'
import type {
  ProjectAspectRatio,
  ProjectItem,
  ProjectMode,
  ProjectSort,
  ProjectStatus,
  ProjectStyleOption,
} from '@/types'
import { currentLocaleTag, formatRelativeTime } from '@/utils/format'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 创作工作台 · 项目库 — 两级管理入口 + 按模式打开 */

const router = useRouter()
const route = useRoute()
const { t } = useI18n()

type StatusTab = 'all' | ProjectStatus
type OpenMenu = null | 'search' | 'sort' | 'filter'
type ModeFilter = '' | ProjectMode
type CreateMode = Extract<ProjectMode, 'pipeline' | 'canvas'>

const STATUS_TAB_IDS: StatusTab[] = ['all', 'active', 'draft', 'done', 'archived']

const STATUS_I18N: Record<StatusTab, string> = {
  all: 'projects.statusAll',
  active: 'projects.statusActive',
  draft: 'projects.statusDraft',
  done: 'projects.statusDone',
  archived: 'projects.statusArchived',
}

const ASPECT_IDS: ProjectAspectRatio[] = ['16:9', '9:16', '1:1', '4:3', '3:4']

const ASPECT_KEY: Record<ProjectAspectRatio, string> = {
  '16:9': 'projects.aspect_16_9',
  '9:16': 'projects.aspect_9_16',
  '1:1': 'projects.aspect_1_1',
  '4:3': 'projects.aspect_4_3',
  '3:4': 'projects.aspect_3_4',
}

const STAGE_TOTAL = 3

const statusTabs = computed(() =>
  STATUS_TAB_IDS.map((id) => ({
    id,
    label: t(STATUS_I18N[id]),
  })),
)

function statusLabel(status: ProjectStatus) {
  return t(STATUS_I18N[status])
}

function displayName(project: ProjectItem) {
  if (project.untitled || !project.name.trim()) return t('projects.untitledLabel')
  return project.name
}

function modeLabel(mode: ProjectMode) {
  if (mode === 'canvas') return t('projects.filterCanvas')
  if (mode === 'free') return t('projects.filterFree')
  return t('projects.filterPipeline')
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
const createMode = ref<CreateMode>('pipeline')
const createStyleId = ref('')
const createAspect = ref<ProjectAspectRatio>('16:9')
const createNote = ref('')
const nameInputRef = ref<HTMLInputElement | null>(null)
const styleDropdownRef = ref<HTMLElement | null>(null)

const showRenameModal = ref(false)
const renameTarget = ref<ProjectItem | null>(null)
const renameDraft = ref('')
const renameInputRef = ref<HTMLInputElement | null>(null)

const showMoveModal = ref(false)
const moveSource = ref<ProjectItem | null>(null)
const moveTargetId = ref('')
const moveEpisodeName = ref('')

const toolsRef = ref<HTMLElement | null>(null)
const pageRef = ref<HTMLElement | null>(null)

onClickOutside(toolsRef, () => {
  if (openMenu.value) openMenu.value = null
})

onClickOutside(pageRef, () => {
  cardMenuId.value = null
})

onClickOutside(styleDropdownRef, () => {
  styleMenuOpen.value = false
})

function parseModeQuery(raw: unknown): CreateMode | '' {
  if (raw === 'pipeline' || raw === 'canvas') return raw
  return ''
}

function applyRouteQuery() {
  const mode = parseModeQuery(route.query.mode)
  // mode 只预填「新建」默认模式，不筛列表、不自动弹窗
  if (mode) createMode.value = mode
}

onMounted(async () => {
  const [list, styles] = await Promise.all([
    projectsService.getProjects(),
    projectsService.getStyles(),
  ])
  projects.value = list
  styleOptions.value = styles
  createStyleId.value = styles[0]?.id ?? ''
  loading.value = false
  applyRouteQuery()
})

watch(
  () => route.query.mode,
  () => {
    if (!loading.value) applyRouteQuery()
  },
)

const selectedStyle = computed(
  () => styleOptions.value.find((s) => s.id === createStyleId.value) ?? styleOptions.value[0],
)

const filteredProjects = computed(() => {
  const q = query.value.trim().toLowerCase()

  const list = projects.value.filter((p) => {
    if (statusTab.value !== 'all' && p.status !== statusTab.value) return false
    if (modeFilter.value && p.mode !== modeFilter.value) return false
    const label = displayName(p).toLowerCase()
    if (
      q &&
      !label.includes(q) &&
      !p.name.toLowerCase().includes(q) &&
      !(p.summary?.toLowerCase().includes(q) ?? false) &&
      !(p.styleLabel?.toLowerCase().includes(q) ?? false) &&
      !(p.note?.toLowerCase().includes(q) ?? false) &&
      !(p.tags?.some((tag) => tag.toLowerCase().includes(q)) ?? false)
    ) {
      return false
    }
    return true
  })

  return [...list].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1
    if (!a.pinned && b.pinned) return 1

    let cmp = 0
    if (sortBy.value === 'name') {
      cmp = displayName(a).localeCompare(displayName(b), currentLocaleTag())
    } else if (sortBy.value === 'created') {
      cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    } else {
      cmp = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
    }
    return sortAsc.value ? cmp : -cmp
  })
})

const untitledProjects = computed(() =>
  filteredProjects.value.filter((p) => p.untitled || !p.name.trim()),
)

const namedProjects = computed(() =>
  filteredProjects.value.filter((p) => !p.untitled && !!p.name.trim()),
)

const moveTargets = computed(() =>
  projects.value.filter(
    (p) =>
      p.id !== moveSource.value?.id &&
      p.status !== 'archived' &&
      (p.mode === 'pipeline' || p.mode === 'canvas'),
  ),
)

const hasActiveFilter = computed(() => !!modeFilter.value)
const canSubmitCreate = computed(() => !!createStyleId.value && !!createMode.value)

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
  const qMode = parseModeQuery(route.query.mode)
  createMode.value = qMode || createMode.value || 'pipeline'
  createName.value = ''
  createStyleId.value = styleOptions.value[0]?.id ?? ''
  createAspect.value = '16:9'
  createNote.value = ''
  styleMenuOpen.value = false
  openMenu.value = null
  cardMenuId.value = null
  showCreateModal.value = true
  await nextTick()
  nameInputRef.value?.focus()
}

function closeCreate() {
  showCreateModal.value = false
  styleMenuOpen.value = false
}

function selectStyle(id: string) {
  createStyleId.value = id
  styleMenuOpen.value = false
}

async function openProject(project: ProjectItem) {
  cardMenuId.value = null
  if (multiSelect.value) {
    toggleSelect(project.id)
    return
  }
  if (project.mode === 'canvas') {
    const episodeId = await projectsService.getActiveEpisodeId(project.id)
    await router.push({
      name: 'canvas',
      query: { projectId: project.id, episodeId },
    })
    return
  }
  await router.push({ name: 'project-workspace', params: { id: project.id } })
}

async function createProject() {
  if (!canSubmitCreate.value) return
  const style = selectedStyle.value
  const name = createName.value.trim()
  const note = createNote.value.trim()
  const untitled = !name
  const item = await projectsService.createProject({
    name,
    untitled,
    mode: createMode.value,
    cover: style?.cover ?? null,
    styleId: style?.id,
    styleLabel: style?.label,
    aspectRatio: createAspect.value,
    note: note || undefined,
    summary:
      note ||
      t('projects.summaryFallback', {
        style: style?.label ?? t('projects.defaultStyle'),
        aspect: createAspect.value,
      }),
    tags: style?.label ? [style.label] : [],
    stageLabel:
      createMode.value === 'canvas' ? t('projects.stageCanvas') : t('projects.stageScript'),
  })
  projects.value = await projectsService.getProjects()
  closeCreate()
  statusTab.value = 'all'
  await openProject(item)
}

async function quickCreate(mode?: CreateMode) {
  const m = mode || parseModeQuery(route.query.mode) || createMode.value || 'pipeline'
  createMode.value = m
  const style = styleOptions.value[0]
  const item = await projectsService.createProject({
    untitled: true,
    mode: m,
    cover: style?.cover ?? null,
    styleId: style?.id,
    styleLabel: style?.label,
    aspectRatio: '16:9',
    summary: t('projects.summaryFallback', {
      style: style?.label ?? t('projects.defaultStyle'),
      aspect: '16:9',
    }),
    tags: style?.label ? [style.label] : [],
    stageLabel: m === 'canvas' ? t('projects.stageCanvas') : t('projects.stageScript'),
  })
  projects.value = await projectsService.getProjects()
  statusTab.value = 'all'
  await openProject(item)
}

function duplicateProject(project: ProjectItem) {
  void (async () => {
    const copy = await projectsService.createProject({
      name: t('projects.copyName', { name: displayName(project) }),
      mode: project.mode === 'free' ? 'pipeline' : (project.mode as CreateMode),
      cover: project.cover,
      styleId: project.styleId,
      styleLabel: project.styleLabel,
      aspectRatio: project.aspectRatio,
      note: project.note,
      summary: project.summary,
      tags: project.tags,
      stageLabel: project.stageLabel,
    })
    await projectsService.updateProject(copy.id, {
      status: project.status === 'archived' ? 'draft' : project.status,
    })
    projects.value = await projectsService.getProjects()
  })()
  cardMenuId.value = null
}

async function archiveProject(project: ProjectItem) {
  const next = project.status === 'archived' ? 'draft' : 'archived'
  await projectsService.updateProject(project.id, { status: next })
  projects.value = await projectsService.getProjects()
  cardMenuId.value = null
}

async function deleteProject(project: ProjectItem) {
  if (!confirm(t('projects.deleteConfirm', { name: displayName(project) }))) return
  await projectsService.deleteProject(project.id)
  projects.value = await projectsService.getProjects()
  selected.value.delete(project.id)
  cardMenuId.value = null
}

async function batchDelete() {
  if (!selected.value.size) {
    alert(t('projects.selectBeforeDelete'))
    return
  }
  if (!confirm(t('projects.batchDeleteConfirm', { count: selected.value.size }))) return
  for (const id of selected.value) {
    await projectsService.deleteProject(id)
  }
  projects.value = await projectsService.getProjects()
  selected.value.clear()
  multiSelect.value = false
}

async function openRename(project: ProjectItem) {
  cardMenuId.value = null
  renameTarget.value = project
  renameDraft.value = project.untitled ? '' : project.name
  showRenameModal.value = true
  await nextTick()
  renameInputRef.value?.focus()
  renameInputRef.value?.select()
}

function closeRename() {
  showRenameModal.value = false
  renameTarget.value = null
  renameDraft.value = ''
}

async function confirmRename() {
  if (!renameTarget.value) return
  await projectsService.renameProject(renameTarget.value.id, renameDraft.value)
  projects.value = await projectsService.getProjects()
  closeRename()
}

function openMove(project: ProjectItem) {
  cardMenuId.value = null
  moveSource.value = project
  moveTargetId.value = ''
  moveEpisodeName.value = displayName(project)
  showMoveModal.value = true
}

function closeMove() {
  showMoveModal.value = false
  moveSource.value = null
  moveTargetId.value = ''
  moveEpisodeName.value = ''
}

async function confirmMove() {
  if (!moveSource.value || !moveTargetId.value) return
  const result = await projectsService.moveUntitledAsEpisode(
    moveSource.value.id,
    moveTargetId.value,
    moveEpisodeName.value,
  )
  projects.value = await projectsService.getProjects()
  closeMove()
  const target = projects.value.find((p) => p.id === result.targetProjectId)
  if (target) await openProject(target)
}

function toggleCardMenu(id: string, e: MouseEvent) {
  e.stopPropagation()
  cardMenuId.value = cardMenuId.value === id ? null : id
  openMenu.value = null
}

function onModalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    closeCreate()
    closeRename()
    closeMove()
  }
}
</script>

<template>
  <div v-if="!loading" ref="pageRef" class="assets-page projects-page">
    <h2 class="assets-heading">{{ t('projects.title') }}</h2>

    <div class="assets-bar">
      <div class="assets-tabs">
        <button
          v-for="tab in statusTabs"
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
        <div class="assets-action-btns">
          <button type="button" class="asset-btn assets-text-btn" @click="quickCreate()">
            {{ t('projects.quickCreate') }}
          </button>
          <button type="button" class="asset-btn primary assets-text-btn" @click="openCreate">
            <NavIcon name="plus" />
            {{ t('projects.new') }}
          </button>
        </div>

        <div class="assets-tool-group">
          <div class="assets-tool-wrap">
            <button
              type="button"
              class="assets-icon-btn"
              :class="{ active: openMenu === 'search' || !!query }"
              :title="t('common.search')"
              @click="toggleMenu('search')"
            >
              <NavIcon name="search" />
            </button>
            <div v-if="openMenu === 'search'" class="assets-pop assets-pop-search">
              <input
                v-model="query"
                type="text"
                class="asset-search"
                :placeholder="t('projects.searchPlaceholder')"
                autofocus
              />
            </div>
          </div>

          <div class="assets-tool-wrap">
            <button
              type="button"
              class="assets-icon-btn"
              :class="{ active: openMenu === 'sort' }"
              :title="t('common.sort')"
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
                {{ t('projects.sortUpdated') }}
                <NavIcon v-if="sortBy === 'updated' && !sortAsc" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: sortBy === 'created' && !sortAsc }"
                @click="setSort('created', false)"
              >
                {{ t('projects.sortCreated') }}
                <NavIcon v-if="sortBy === 'created' && !sortAsc" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: sortBy === 'name' && sortAsc }"
                @click="setSort('name', true)"
              >
                {{ t('projects.sortName') }}
                <NavIcon v-if="sortBy === 'name' && sortAsc" name="check" />
              </button>
            </div>
          </div>

          <button
            type="button"
            class="assets-icon-btn"
            :class="{ active: multiSelect }"
            :title="t('common.multiSelect')"
            @click="toggleMultiSelect"
          >
            <NavIcon name="listCheck" />
          </button>

          <button
            v-if="multiSelect"
            type="button"
            class="assets-icon-btn"
            :title="t('projects.batchDelete')"
            @click="batchDelete"
          >
            <NavIcon name="trash" />
          </button>

          <div class="assets-tool-wrap">
            <button
              type="button"
              class="assets-icon-btn"
              :class="{ active: openMenu === 'filter' || hasActiveFilter }"
              :title="t('common.filter')"
              @click="toggleMenu('filter')"
            >
              <NavIcon name="filter" />
            </button>
            <div v-if="openMenu === 'filter'" class="assets-pop assets-pop-filter">
              <p class="assets-pop-group">{{ t('projects.filterMode') }}</p>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: !modeFilter }"
                @click="modeFilter = ''"
              >
                {{ t('projects.filterAllModes') }}
                <NavIcon v-if="!modeFilter" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: modeFilter === 'pipeline' }"
                @click="modeFilter = 'pipeline'"
              >
                {{ t('projects.filterPipeline') }}
                <NavIcon v-if="modeFilter === 'pipeline'" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: modeFilter === 'canvas' }"
                @click="modeFilter = 'canvas'"
              >
                {{ t('projects.filterCanvas') }}
                <NavIcon v-if="modeFilter === 'canvas'" name="check" />
              </button>
              <button
                type="button"
                class="assets-pop-item"
                :class="{ active: modeFilter === 'free' }"
                @click="modeFilter = 'free'"
              >
                {{ t('projects.filterFree') }}
                <NavIcon v-if="modeFilter === 'free'" name="check" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="filteredProjects.length" class="project-grid" :class="{ 'multi-select': multiSelect }">
      <template v-if="untitledProjects.length">
        <p class="projects-section-label">{{ t('projects.untitledSection') }}</p>
        <article
          v-for="project in untitledProjects"
          :key="'u-' + project.id"
          class="project-card"
          :class="{ selected: selected.has(project.id) }"
          @click="openProject(project)"
        >
          <div class="asset-check">{{ selected.has(project.id) ? '✓' : '' }}</div>
          <div class="project-cover">
            <img v-if="project.cover" :src="project.cover" :alt="displayName(project)" />
            <div v-else class="project-cover-empty">{{ t('projects.noCover') }}</div>
            <span class="project-status" :data-status="project.status">
              {{ statusLabel(project.status) }}
            </span>
            <span class="project-mode-badge">{{ modeLabel(project.mode) }}</span>
            <button
              type="button"
              class="project-more"
              :title="t('common.more')"
              @click="toggleCardMenu(project.id, $event)"
            >
              <NavIcon name="more" />
            </button>
            <div v-if="cardMenuId === project.id" class="assets-pop project-card-menu" @click.stop>
              <button type="button" class="assets-pop-item" @click="openProject(project)">
                {{ t('projects.open') }}
              </button>
              <button type="button" class="assets-pop-item" @click="openRename(project)">
                {{ t('projects.rename') }}
              </button>
              <button type="button" class="assets-pop-item" @click="openMove(project)">
                {{ t('projects.moveAsEpisode') }}
              </button>
              <button type="button" class="assets-pop-item" @click="duplicateProject(project)">
                {{ t('projects.copy') }}
                <NavIcon name="copy" />
              </button>
              <button type="button" class="assets-pop-item" @click="archiveProject(project)">
                {{ project.status === 'archived' ? t('projects.unarchive') : t('projects.archive') }}
              </button>
              <button type="button" class="assets-pop-item danger" @click="deleteProject(project)">
                {{ t('common.delete') }}
                <NavIcon name="trash" />
              </button>
            </div>
          </div>
          <div class="project-body">
            <div class="project-title-row">
              <h4>{{ displayName(project) }}</h4>
              <span class="project-untitled-tag">{{ t('projects.untitledBadge') }}</span>
            </div>
            <p class="project-meta">
              <template v-if="project.styleLabel">{{ project.styleLabel }} · </template>
              <template v-if="project.aspectRatio">{{ project.aspectRatio }} · </template>
              {{ formatRelativeTime(project.updatedAt) }}
            </p>
            <div v-if="project.mode === 'pipeline'" class="project-stage">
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
            <p v-else class="project-summary">{{ modeLabel(project.mode) }}</p>
          </div>
        </article>
      </template>

      <p v-if="namedProjects.length && untitledProjects.length" class="projects-section-label">
        {{ t('projects.namedSection') }}
      </p>
      <article
        v-for="project in namedProjects"
        :key="'n-' + project.id"
        class="project-card"
        :class="{ selected: selected.has(project.id) }"
        @click="openProject(project)"
      >
        <div class="asset-check">{{ selected.has(project.id) ? '✓' : '' }}</div>
        <div class="project-cover">
          <img v-if="project.cover" :src="project.cover" :alt="displayName(project)" />
          <div v-else class="project-cover-empty">{{ t('projects.noCover') }}</div>
          <span class="project-status" :data-status="project.status">
            {{ statusLabel(project.status) }}
          </span>
          <span class="project-mode-badge">{{ modeLabel(project.mode) }}</span>
          <button
            type="button"
            class="project-more"
            :title="t('common.more')"
            @click="toggleCardMenu(project.id, $event)"
          >
            <NavIcon name="more" />
          </button>
          <div v-if="cardMenuId === project.id" class="assets-pop project-card-menu" @click.stop>
            <button type="button" class="assets-pop-item" @click="openProject(project)">
              {{ t('projects.open') }}
            </button>
            <button type="button" class="assets-pop-item" @click="openRename(project)">
              {{ t('projects.rename') }}
            </button>
            <button type="button" class="assets-pop-item" @click="openMove(project)">
              {{ t('projects.moveAsEpisode') }}
            </button>
            <button type="button" class="assets-pop-item" @click="duplicateProject(project)">
              {{ t('projects.copy') }}
              <NavIcon name="copy" />
            </button>
            <button type="button" class="assets-pop-item" @click="archiveProject(project)">
              {{ project.status === 'archived' ? t('projects.unarchive') : t('projects.archive') }}
            </button>
            <button type="button" class="assets-pop-item danger" @click="deleteProject(project)">
              {{ t('common.delete') }}
              <NavIcon name="trash" />
            </button>
          </div>
        </div>
        <div class="project-body">
          <div class="project-title-row">
            <h4>{{ displayName(project) }}</h4>
            <span v-if="project.pinned" class="project-pin">{{ t('projects.pin') }}</span>
          </div>
          <p class="project-meta">
            <template v-if="project.styleLabel">{{ project.styleLabel }} · </template>
            <template v-if="project.aspectRatio">{{ project.aspectRatio }} · </template>
            {{ formatRelativeTime(project.updatedAt) }}
          </p>
          <div v-if="project.mode === 'pipeline'" class="project-stage">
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
          <p v-else-if="project.summary" class="project-summary">{{ project.summary }}</p>
        </div>
      </article>
    </div>

    <div v-else class="assets-empty projects-empty">
      <p>{{ t('projects.empty') }}</p>
      <button type="button" class="asset-btn primary" @click="quickCreate()">
        {{ t('projects.quickCreate') }}
      </button>
    </div>

    <Teleport to="body">
      <div
        v-if="showCreateModal"
        class="project-modal-mask"
        tabindex="-1"
        @keydown="onModalKeydown"
        @click.self="closeCreate"
      >
        <div
          class="project-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-project-title"
        >
          <header class="project-modal-head">
            <h3 id="create-project-title">{{ t('projects.newProject') }}</h3>
            <button
              type="button"
              class="project-modal-close"
              :title="t('common.close')"
              @click="closeCreate"
            >
              ×
            </button>
          </header>

          <div class="project-modal-body">
            <div class="project-form-field">
              <span class="project-form-label">{{ t('projects.formMode') }}</span>
              <div class="project-aspect-row">
                <button
                  type="button"
                  class="project-aspect-btn"
                  :class="{ active: createMode === 'pipeline' }"
                  @click="createMode = 'pipeline'"
                >
                  {{ t('projects.filterPipeline') }}
                </button>
                <button
                  type="button"
                  class="project-aspect-btn"
                  :class="{ active: createMode === 'canvas' }"
                  @click="createMode = 'canvas'"
                >
                  {{ t('projects.filterCanvas') }}
                </button>
              </div>
            </div>

            <label class="project-form-field">
              <span class="project-form-label">
                {{ t('projects.formName') }}
                <em>{{ t('projects.formNameOptional') }}</em>
              </span>
              <input
                ref="nameInputRef"
                v-model="createName"
                type="text"
                class="project-form-input"
                :placeholder="t('projects.formNamePlaceholderOptional')"
                maxlength="40"
                @keydown.enter.prevent="createProject"
              />
            </label>

            <div class="project-form-field">
              <span class="project-form-label">{{ t('projects.formStyle') }}</span>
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
                    <strong>{{ selectedStyle?.label ?? t('projects.formSelectStyle') }}</strong>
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
              <span class="project-form-label">{{ t('projects.formAspect') }}</span>
              <div class="project-aspect-row">
                <button
                  v-for="id in ASPECT_IDS"
                  :key="id"
                  type="button"
                  class="project-aspect-btn"
                  :class="{ active: createAspect === id }"
                  @click="createAspect = id"
                >
                  <span class="project-aspect-box" :data-ratio="id.replace(':', '-')" />
                  {{ t(ASPECT_KEY[id]) }}
                </button>
              </div>
            </div>

            <label class="project-form-field">
              <span class="project-form-label">
                {{ t('projects.formNote') }}
                <em>{{ t('projects.formNoteOptional') }}</em>
              </span>
              <textarea
                v-model="createNote"
                class="project-form-textarea"
                rows="3"
                :placeholder="t('projects.formNotePlaceholder')"
                maxlength="200"
              />
            </label>
          </div>

          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" @click="closeCreate">
              {{ t('common.cancel') }}
            </button>
            <button
              type="button"
              class="asset-btn primary"
              :disabled="!canSubmitCreate"
              @click="createProject"
            >
              {{ t('projects.createAndOpen') }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="showRenameModal"
        class="project-modal-mask"
        tabindex="-1"
        @keydown="onModalKeydown"
        @click.self="closeRename"
      >
        <div class="project-modal" role="dialog" aria-modal="true">
          <header class="project-modal-head">
            <h3>{{ t('projects.rename') }}</h3>
            <button type="button" class="project-modal-close" @click="closeRename">×</button>
          </header>
          <div class="project-modal-body">
            <label class="project-form-field">
              <span class="project-form-label">{{ t('projects.formName') }}</span>
              <input
                ref="renameInputRef"
                v-model="renameDraft"
                type="text"
                class="project-form-input"
                :placeholder="t('projects.formNamePlaceholderOptional')"
                maxlength="40"
                @keydown.enter.prevent="confirmRename"
              />
            </label>
          </div>
          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" @click="closeRename">{{ t('common.cancel') }}</button>
            <button type="button" class="asset-btn primary" @click="confirmRename">
              {{ t('common.confirm') }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="showMoveModal"
        class="project-modal-mask"
        tabindex="-1"
        @keydown="onModalKeydown"
        @click.self="closeMove"
      >
        <div class="project-modal" role="dialog" aria-modal="true">
          <header class="project-modal-head">
            <h3>{{ t('projects.moveAsEpisode') }}</h3>
            <button type="button" class="project-modal-close" @click="closeMove">×</button>
          </header>
          <div class="project-modal-body">
            <p class="project-move-hint">{{ t('projects.moveHint') }}</p>
            <label class="project-form-field">
              <span class="project-form-label">{{ t('projects.moveTarget') }}</span>
              <select v-model="moveTargetId" class="project-form-input">
                <option disabled value="">{{ t('projects.moveSelectTarget') }}</option>
                <option v-for="p in moveTargets" :key="p.id" :value="p.id">
                  {{ displayName(p) }} · {{ modeLabel(p.mode) }}
                </option>
              </select>
            </label>
            <label class="project-form-field">
              <span class="project-form-label">{{ t('projects.episodeName') }}</span>
              <input
                v-model="moveEpisodeName"
                type="text"
                class="project-form-input"
                :placeholder="t('projects.episodeNamePlaceholder')"
                maxlength="40"
              />
            </label>
          </div>
          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" @click="closeMove">{{ t('common.cancel') }}</button>
            <button
              type="button"
              class="asset-btn primary"
              :disabled="!moveTargetId"
              @click="confirmMove"
            >
              {{ t('common.confirm') }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>
