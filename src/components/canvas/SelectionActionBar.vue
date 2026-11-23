<script setup lang="ts">
/**
 * 多选操作栏 UI：锚定在选区上方。
 * 当前仅展示交互壳，业务动作后续接入。
 */
import { computed, onBeforeUnmount, onMounted, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import { CANVAS_FLOAT_GAP } from '@/canvas/floatLayout'
import { useSelectionFloatAnchor } from '@/canvas/useSelectionFloatAnchor'

const props = defineProps<{
  nodeIds: string[]
  enabled: boolean
}>()

const { t } = useI18n()
const nodeIdsRef = toRef(props, 'nodeIds')
const enabledRef = toRef(props, 'enabled')

const arrangeOpen = ref(false)
const groupOpen = ref(false)
const barRoot = ref<HTMLElement | null>(null)

const { anchor } = useSelectionFloatAnchor({
  nodeIds: nodeIdsRef,
  enabled: enabledRef,
})

const show = computed(() => props.enabled && props.nodeIds.length >= 2 && anchor.value.visible)

type ArrangeMode = 'grid' | 'horizontal' | 'vertical'

const arrangeItems: { id: ArrangeMode; icon: string; labelKey: string }[] = [
  { id: 'grid', icon: 'grid4', labelKey: 'canvas.selection.arrangeGrid' },
  { id: 'horizontal', icon: 'arrangeH', labelKey: 'canvas.selection.arrangeHorizontal' },
  { id: 'vertical', icon: 'arrangeV', labelKey: 'canvas.selection.arrangeVertical' },
]

function closeMenus() {
  arrangeOpen.value = false
  groupOpen.value = false
}

function toggleArrange() {
  groupOpen.value = false
  arrangeOpen.value = !arrangeOpen.value
}

function toggleGroup() {
  arrangeOpen.value = false
  groupOpen.value = !groupOpen.value
}

function onArrange(_mode: ArrangeMode) {
  // UI 占位：后续接排列逻辑
  arrangeOpen.value = false
}

function onAction(_id: 'saveAsset' | 'duplicate' | 'group' | 'align' | 'delete') {
  // UI 占位：后续接业务
  closeMenus()
}

function onDocPointerDown(ev: PointerEvent) {
  const target = ev.target as Node | null
  if (barRoot.value?.contains(target)) return
  closeMenus()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-show="show"
      ref="barRoot"
      class="ff-selection-bar nodrag nopan nowheel"
      role="toolbar"
      :aria-label="t('canvas.selection.toolbarLabel')"
      :style="{
        top: `${anchor.top}px`,
        left: `${anchor.left}px`,
        transform: `translate(-50%, calc(-100% - ${CANVAS_FLOAT_GAP}px))`,
      }"
      @mousedown.stop
      @pointerdown.stop
      @wheel.stop
    >
      <div class="ff-selection-bar-inner">
        <div class="ff-sel-arrange">
          <button
            type="button"
            class="ff-sel-ico"
            :class="{ open: arrangeOpen }"
            :title="t('canvas.selection.arrange')"
            :aria-expanded="arrangeOpen"
            @click="toggleArrange"
          >
            <NavIcon name="grid4" />
          </button>
          <div v-if="arrangeOpen" class="ff-sel-menu ff-sel-menu--arrange" role="menu">
            <button
              v-for="item in arrangeItems"
              :key="item.id"
              type="button"
              class="ff-sel-menu-item"
              role="menuitem"
              @click="onArrange(item.id)"
            >
              <NavIcon :name="item.icon" />
              <span>{{ t(item.labelKey) }}</span>
            </button>
          </div>
        </div>

        <span class="ff-sel-divider" aria-hidden="true" />

        <button type="button" class="ff-sel-btn" @click="onAction('saveAsset')">
          <NavIcon name="sparkle" />
          <span>{{ t('canvas.selection.saveAsset') }}</span>
        </button>

        <button type="button" class="ff-sel-btn" @click="onAction('duplicate')">
          <NavIcon name="copy" />
          <span>{{ t('canvas.selection.duplicate') }}</span>
        </button>

        <div class="ff-sel-group">
          <button
            type="button"
            class="ff-sel-btn"
            :class="{ open: groupOpen }"
            :aria-expanded="groupOpen"
            @click="toggleGroup"
          >
            <NavIcon name="groupFrame" />
            <span>{{ t('canvas.selection.group') }}</span>
            <NavIcon name="chevronDown" class="ff-sel-chevron" />
          </button>
          <div v-if="groupOpen" class="ff-sel-menu" role="menu">
            <button
              type="button"
              class="ff-sel-menu-item"
              role="menuitem"
              @click="onAction('group')"
            >
              <NavIcon name="groupFrame" />
              <span>{{ t('canvas.selection.group') }}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          class="ff-sel-btn"
          :title="t('canvas.selection.align')"
          @click="onAction('align')"
        >
          <NavIcon name="alignCenter" />
          <span>{{ t('canvas.selection.align') }}</span>
        </button>

        <button
          type="button"
          class="ff-sel-btn ff-sel-btn--danger"
          :title="t('canvas.selection.delete')"
          @click="onAction('delete')"
        >
          <NavIcon name="trash" />
          <span>{{ t('canvas.selection.delete') }}</span>
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-selection-bar {
  position: fixed;
  z-index: 1120;
  pointer-events: auto;
  width: max-content;
  max-width: calc(100vw - 16px);
}

.ff-selection-bar-inner {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 8px;
  border-radius: 12px;
  background: rgba(32, 33, 38, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
  color: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.ff-sel-divider {
  width: 1px;
  height: 18px;
  margin: 0 6px;
  background: rgba(255, 255, 255, 0.14);
  flex-shrink: 0;
}

.ff-sel-ico,
.ff-sel-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  transition: background 0.15s ease;
}

.ff-sel-ico {
  width: 32px;
  height: 32px;
  justify-content: center;
  padding: 0;
}

.ff-sel-btn {
  height: 32px;
  padding: 0 10px;
}

.ff-sel-ico:hover,
.ff-sel-btn:hover,
.ff-sel-ico.open,
.ff-sel-btn.open {
  background: rgba(255, 255, 255, 0.1);
}

.ff-sel-btn--danger:hover {
  background: rgba(239, 68, 68, 0.18);
  color: #fecaca;
}

.ff-sel-ico :deep(.icon),
.ff-sel-btn :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
  color: inherit;
}

.ff-sel-ico :deep(.icon svg),
.ff-sel-btn :deep(.icon svg) {
  width: 16px;
  height: 16px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.8;
}

.ff-sel-chevron {
  margin-left: -2px;
  opacity: 0.75;
}

.ff-sel-chevron :deep(svg) {
  width: 14px !important;
  height: 14px !important;
}

.ff-sel-arrange,
.ff-sel-group {
  position: relative;
}

.ff-sel-menu {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  min-width: 148px;
  padding: 6px;
  border-radius: 12px;
  background: rgba(32, 33, 38, 0.98);
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
  z-index: 2;
}

.ff-sel-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.92);
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
  cursor: pointer;
  text-align: left;
}

.ff-sel-menu-item:hover {
  background: rgba(255, 255, 255, 0.1);
}

.ff-sel-menu-item :deep(.icon) {
  width: 16px;
  height: 16px;
}

.ff-sel-menu-item :deep(.icon svg) {
  width: 16px;
  height: 16px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.8;
}

:root[data-theme='light'] .ff-selection-bar-inner,
:root[data-theme='light'] .ff-sel-menu {
  background: rgba(255, 255, 255, 0.96);
  border-color: rgba(15, 23, 42, 0.1);
  color: #0f172a;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.12);
}

:root[data-theme='light'] .ff-sel-divider {
  background: rgba(15, 23, 42, 0.12);
}

:root[data-theme='light'] .ff-sel-ico:hover,
:root[data-theme='light'] .ff-sel-btn:hover,
:root[data-theme='light'] .ff-sel-ico.open,
:root[data-theme='light'] .ff-sel-btn.open,
:root[data-theme='light'] .ff-sel-menu-item:hover {
  background: rgba(15, 23, 42, 0.06);
}

@media (max-width: 720px) {
  .ff-sel-btn span {
    display: none;
  }

  .ff-sel-chevron {
    display: none;
  }
}
</style>
