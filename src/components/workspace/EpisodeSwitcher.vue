<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import type { ProjectTreeNode } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 顶栏剧集下拉选择 + 新增 */
const props = defineProps<{
  nodes: ProjectTreeNode[]
  activeNodeId: string | null
}>()

const emit = defineEmits<{
  select: [id: string]
  addEpisode: [name: string]
  renameEpisode: [id: string, name: string]
  deleteEpisode: [id: string]
}>()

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

const dialogTitle = computed(() => (dialogMode.value === 'rename' ? '重命名' : '新增剧集'))

function closeDropdown() {
  open.value = false
  menuId.value = null
}

function toggleDropdown() {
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
  if (!name) {
    inputRef.value?.focus()
    return
  }
  if (dialogMode.value === 'rename' && editingId.value) {
    emit('renameEpisode', editingId.value, name)
  } else {
    emit('addEpisode', name)
  }
  closeDialog()
}

function confirmDelete(node: ProjectTreeNode) {
  menuId.value = null
  if (!confirm(`确定删除「${node.name}」？`)) return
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
  <div class="ws-ep-switch">
    <button
      type="button"
      class="ws-ep-trigger"
      :class="{ open }"
      @click="toggleDropdown"
    >
      <NavIcon name="episode" />
      <span class="ws-ep-trigger-label">{{ activeEpisode?.name || '选择剧集' }}</span>
      <NavIcon name="chevronDown" />
    </button>

    <button type="button" class="ws-ep-add" title="新增剧集" @click="openAdd">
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
        <span class="ws-ep-option-name">{{ node.name }}</span>
        <span v-if="node.statusLabel" class="ws-ep-option-meta">{{ node.statusLabel }}</span>
        <button
          type="button"
          class="ws-ep-option-more"
          title="更多"
          @click="toggleMenu(node.id, $event)"
        >
          <NavIcon name="moreHoriz" />
        </button>
        <div v-if="menuId === node.id" class="assets-pop ws-ep-pop" @click.stop>
          <button type="button" class="assets-pop-item" @click="openRename(node)">
            重命名
          </button>
          <button type="button" class="assets-pop-item danger" @click="confirmDelete(node)">
            删除
          </button>
        </div>
      </button>
      <p v-if="!list.length" class="ws-ep-empty">暂无剧集，点击右侧 + 新增</p>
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
            <button type="button" class="project-modal-close" title="关闭" @click="closeDialog">×</button>
          </header>
          <div class="project-modal-body">
            <label class="project-form-field">
              <span class="project-form-label">名称</span>
              <input
                ref="inputRef"
                v-model="draftName"
                type="text"
                class="project-form-input"
                placeholder="第一集/番外"
                maxlength="40"
                @keydown.enter.prevent="confirmDialog"
              />
            </label>
          </div>
          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" @click="closeDialog">取消</button>
            <button type="button" class="asset-btn primary" @click="confirmDialog">确定</button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>
