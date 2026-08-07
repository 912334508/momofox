<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ProjectTreeNode } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 顶栏剧集下拉选择 + 新增；单集时弱化展示但仍可新增 */
const props = defineProps<{
  nodes: ProjectTreeNode[]
  activeNodeId: string | null
  /** 仅一集时收起下拉，只保留名称与新增 */
  compact?: boolean
}>()

const emit = defineEmits<{
  select: [id: string]
  addEpisode: [name: string]
  renameEpisode: [id: string, name: string]
  deleteEpisode: [id: string]
}>()

const { t } = useI18n()

const open = ref(false)
const menuId = ref<string | null>(null)
const dialogMode = ref<'add' | 'rename' | null>(null)
const editingId = ref<string | null>(null)
const draftName = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

const list = computed(() =>
  props.nodes
    .filter((n) => n.type === 'episode')
    .sort((a, b) => a.order - b.order),
)

const activeEpisode = computed(
  () => list.value.find((n) => n.id === props.activeNodeId) ?? null,
)

const isCompact = computed(() => props.compact ?? list.value.length <= 1)

const dialogTitle = computed(() =>
  dialogMode.value === 'rename' ? t('projects.renameEpisode') : t('projects.addEpisode'),
)

function episodeLabel(node: ProjectTreeNode | null) {
  if (!node) return t('projects.selectEpisode')
  return node.name?.trim() ? node.name : t('projects.untitledEpisode')
}

function closeDropdown() {
  open.value = false
  menuId.value = null
}

function toggleDropdown() {
  if (isCompact.value && list.value.length <= 1) return
  open.value = !open.value
  menuId.value = null
}

function selectItem(id: string) {
  emit('select', id)
  closeDropdown()
}

function toggleMenu(id: string, e: MouseEvent) {
  e.stopPropagation()
  menuId.value = menuId.value === id ? null : id
}

async function openAdd() {
  closeDropdown()
  editingId.value = null
  draftName.value = ''
  dialogMode.value = 'add'
  await nextTick()
  inputRef.value?.focus()
}

async function openRename(node: ProjectTreeNode) {
  menuId.value = null
  open.value = false
  editingId.value = node.id
  draftName.value = node.name
  dialogMode.value = 'rename'
  await nextTick()
  inputRef.value?.focus()
  inputRef.value?.select()
}

function closeDialog() {
  dialogMode.value = null
  editingId.value = null
  draftName.value = ''
}

function confirmDialog() {
  const name = draftName.value.trim()
  if (dialogMode.value === 'rename' && editingId.value) {
    emit('renameEpisode', editingId.value, name)
  } else {
    emit('addEpisode', name)
  }
  closeDialog()
}

function confirmDelete(node: ProjectTreeNode) {
  menuId.value = null
  if (!confirm(t('projects.deleteEpisodeConfirm', { name: episodeLabel(node) }))) return
  emit('deleteEpisode', node.id)
  if (props.activeNodeId === node.id) closeDropdown()
}

function onGlobalKeydown(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (dialogMode.value) closeDialog()
  else if (menuId.value) menuId.value = null
  else if (open.value) closeDropdown()
}

onMounted(() => window.addEventListener('keydown', onGlobalKeydown))
onUnmounted(() => window.removeEventListener('keydown', onGlobalKeydown))
</script>

<template>
  <div class="ws-ep-switch" :class="{ compact: isCompact }">
    <button
      type="button"
      class="ws-ep-trigger"
      :class="{ open, static: isCompact && list.length <= 1 }"
      @click="toggleDropdown"
    >
      <NavIcon name="episode" />
      <span class="ws-ep-trigger-label">{{ episodeLabel(activeEpisode) }}</span>
      <NavIcon v-if="!(isCompact && list.length <= 1)" name="chevronDown" />
    </button>

    <button type="button" class="ws-ep-add" :title="t('projects.addEpisode')" @click="openAdd">
      <NavIcon name="plus" />
    </button>

    <div v-if="open" class="ws-ep-menu" @click.stop>
      <button
        v-for="node in list"
        :key="node.id"
        type="button"
        class="ws-ep-option"
        :class="{ active: activeNodeId === node.id }"
        @click="selectItem(node.id)"
      >
        <NavIcon name="episode" />
        <span class="ws-ep-option-name">{{ episodeLabel(node) }}</span>
        <span v-if="node.statusLabel" class="ws-ep-option-meta">{{ node.statusLabel }}</span>
        <button
          type="button"
          class="ws-ep-option-more"
          :title="t('common.more')"
          @click="toggleMenu(node.id, $event)"
        >
          <NavIcon name="moreHoriz" />
        </button>
        <div v-if="menuId === node.id" class="assets-pop ws-ep-pop" @click.stop>
          <button type="button" class="assets-pop-item" @click="openRename(node)">
            {{ t('projects.rename') }}
          </button>
          <button
            v-if="list.length > 1"
            type="button"
            class="assets-pop-item danger"
            @click="confirmDelete(node)"
          >
            {{ t('common.delete') }}
          </button>
        </div>
      </button>
      <p v-if="!list.length" class="ws-ep-empty">{{ t('projects.noEpisodes') }}</p>
    </div>

    <Teleport to="body">
      <div v-if="open" class="ws-ep-mask" @click="closeDropdown" />
    </Teleport>

    <Teleport to="body">
      <div
        v-if="dialogMode"
        class="project-modal-mask"
        tabindex="-1"
        @click.self="closeDialog"
      >
        <div class="project-modal ws-add-modal" role="dialog" aria-modal="true" aria-labelledby="ws-ep-dialog-title">
          <header class="project-modal-head">
            <h3 id="ws-ep-dialog-title">{{ dialogTitle }}</h3>
            <button
              type="button"
              class="project-modal-close"
              :title="t('common.close')"
              @click="closeDialog"
            >
              ×
            </button>
          </header>
          <div class="project-modal-body">
            <label class="project-form-field">
              <span class="project-form-label">
                {{ t('projects.episodeName') }}
                <em>{{ t('projects.formNameOptional') }}</em>
              </span>
              <input
                ref="inputRef"
                v-model="draftName"
                type="text"
                class="project-form-input"
                :placeholder="t('projects.episodeNamePlaceholder')"
                maxlength="40"
                @keydown.enter.prevent="confirmDialog"
              />
            </label>
          </div>
          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" @click="closeDialog">{{ t('common.cancel') }}</button>
            <button type="button" class="asset-btn primary" @click="confirmDialog">
              {{ t('common.confirm') }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>
