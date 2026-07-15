<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { useRouter } from 'vue-router'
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

/** 创作工作台 · 项目库 — 新建居中弹窗 + 列表管理 */

const router = useRouter()
const { t } = useI18n()

type StatusTab = 'all' | ProjectStatus
type OpenMenu = null | 'search' | 'sort' | 'filter'
type ModeFilter = '' | ProjectMode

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

const STAGE_TOTAL = 5

const statusTabs = computed(() =>
  STATUS_TAB_IDS.map((id) => ({
    id,
    label: t(STATUS_I18N[id]),
  })),
)

function statusLabel(status: ProjectStatus) {
  return t(STATUS_I18N[status])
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
    if (sortBy.value === 'name') cmp = a.name.localeCompare(b.name, currentLocaleTag())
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
  createName.value = t('projects.unnamed', { n: projects.value.length + 1 })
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
    stageLabel: t('projects.stageScript'),
    stageIndex: 0,
    progress: 0,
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
    name: t('projects.copyName', { name: project.name }),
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
  if (!confirm(t('projects.deleteConfirm', { name: project.name }))) return
  projects.value = projects.value.filter((p) => p.id !== project.id)
  selected.value.delete(project.id)
  cardMenuId.value = null
}

function batchDelete() {
  if (!selected.value.size) {
    alert(t('projects.selectBeforeDelete'))
    return
  }
  if (!confirm(t('projects.batchDeleteConfirm', { count: selected.value.size }))) return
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
        <button type="button" class="asset-btn primary assets-add-btn" @click="openCreate">
          <NavIcon name="plus" />
          {{ t('projects.new') }}
        </button>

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
            <div v-else class="project-cover-empty">{{ t('projects.noCover') }}</div>
            <span class="project-status" :data-status="project.status">
              {{ statusLabel(project.status) }}
            </span>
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
              <h4>{{ project.name }}</h4>
              <span v-if="project.pinned" class="project-pin">{{ t('projects.pin') }}</span>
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
        <p>{{ t('projects.empty') }}</p>
        <button type="button" class="asset-btn primary" @click="openCreate">
          {{ t('projects.newProject') }}
        </button>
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
        <div
          ref="modalCardRef"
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
            <label class="project-form-field">
              <span class="project-form-label">{{ t('projects.formName') }}</span>
              <input
                ref="nameInputRef"
                v-model="createName"
                type="text"
                class="project-form-input"
                :placeholder="t('projects.formNamePlaceholder')"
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
              {{ t('projects.createProject') }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>
