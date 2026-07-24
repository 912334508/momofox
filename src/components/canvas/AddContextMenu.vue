<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'

export type ContextParamKind = 'text' | 'image'

const props = defineProps<{
  open: boolean
  /** 锚定到左侧 + 按钮，用于 fixed 定位 */
  anchorEl?: HTMLElement | null
  /** 直接指定屏幕坐标（拉线到空白时用） */
  anchorPoint?: { x: number; y: number } | null
}>()

const emit = defineEmits<{
  pick: [kind: ContextParamKind]
  close: []
}>()

const { t } = useI18n()
const rootRef = ref<HTMLElement | null>(null)
const pos = ref({ top: 0, left: 0 })

const items: Array<{ kind: ContextParamKind; icon: string }> = [
  { kind: 'text', icon: 'textLines' },
  { kind: 'image', icon: 'imageFrame' },
]

function updatePosition() {
  const menuW = rootRef.value?.offsetWidth || 160
  const menuH = rootRef.value?.offsetHeight || 96
  const gap = 4

  if (props.anchorPoint) {
    let left = props.anchorPoint.x + gap
    let top = props.anchorPoint.y - menuH / 2
    if (left + menuW > window.innerWidth - 8) left = props.anchorPoint.x - menuW - gap
    if (left < 8) left = 8
    if (top < 8) top = 8
    if (top + menuH > window.innerHeight - 8) {
      top = Math.max(8, window.innerHeight - menuH - 8)
    }
    pos.value = { top, left }
    return
  }

  const anchor = props.anchorEl
  if (!anchor) return
  const rect = anchor.getBoundingClientRect()
  let left = rect.left - menuW - gap
  let top = rect.top + rect.height / 2 - menuH / 2
  if (left < 8) left = rect.right + gap
  if (top < 8) top = 8
  if (top + menuH > window.innerHeight - 8) {
    top = Math.max(8, window.innerHeight - menuH - 8)
  }
  pos.value = { top, left }
}

function onPick(kind: ContextParamKind) {
  emit('pick', kind)
  emit('close')
}

function onDocPointerDown(ev: PointerEvent) {
  const el = ev.target as HTMLElement | null
  if (!el) return
  if (
    el.closest?.('.ff-add-context') ||
    el.closest?.('.ff-expand.left') ||
    el.closest?.('.ff-handle-plus') ||
    el.closest?.('.ff-handle-plus-face') ||
    el.closest?.('.ff-handle-plus-anchor')
  ) {
    return
  }
  emit('close')
}

function onViewportChange() {
  if (!props.open) return
  updatePosition()
}

watch(
  () => [props.open, props.anchorEl, props.anchorPoint] as const,
  async ([open]) => {
    if (!open) return
    await nextTick()
    updatePosition()
    requestAnimationFrame(() => updatePosition())
  },
)

watch(
  () => props.open,
  (open) => {
    if (open) {
      // 推迟绑定，避免打开当次的 pointer 序列误关菜单
      window.setTimeout(() => {
        if (!props.open) return
        window.addEventListener('pointerdown', onDocPointerDown, true)
      }, 0)
      window.addEventListener('resize', onViewportChange)
      window.addEventListener('scroll', onViewportChange, true)
      window.addEventListener('wheel', onViewportChange, { passive: true, capture: true })
    } else {
      window.removeEventListener('pointerdown', onDocPointerDown, true)
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
      window.removeEventListener('wheel', onViewportChange, true)
    }
  },
)

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', onDocPointerDown, true)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
  window.removeEventListener('wheel', onViewportChange, true)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="rootRef"
      class="ff-add-context"
      role="menu"
      :aria-label="t('canvas.params.addContext')"
      :style="{ top: `${pos.top}px`, left: `${pos.left}px` }"
      @click.stop
      @wheel.stop
    >
      <p class="ff-add-context-title">{{ t('canvas.params.addContext') }}</p>
      <div class="ff-add-context-items">
        <button
          v-for="item in items"
          :key="item.kind"
          type="button"
          class="ff-add-context-item"
          role="menuitem"
          @click.stop="onPick(item.kind)"
        >
          <span class="ff-add-context-ico" aria-hidden="true">
            <NavIcon :name="item.icon" />
          </span>
          <span>{{ t(`canvas.kind.${item.kind}`) }}</span>
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-add-context {
  position: fixed;
  z-index: 4000;
  min-width: 148px;
  padding: 10px 10px 8px;
  border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--border) 90%, transparent);
  background: color-mix(in srgb, var(--sidebar-bg) 96%, #fff 8%);
  box-shadow: 0 12px 32px var(--shadow);
  backdrop-filter: blur(14px);
  animation: ff-add-context-in 0.14s ease;
}
/* 向加号延伸隐形热区，光标穿过空隙时不丢悬停目标 */
.ff-add-context::after {
  content: '';
  position: absolute;
  top: 0;
  right: -14px;
  width: 14px;
  height: 100%;
}
@keyframes ff-add-context-in {
  from {
    opacity: 0;
    transform: translateX(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.ff-add-context-title {
  margin: 0 4px 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text3);
  line-height: 1.2;
}
.ff-add-context-items {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ff-add-context-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  border: none;
  border-radius: 999px;
  padding: 7px 10px 7px 7px;
  background: transparent;
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
}
.ff-add-context-item:hover,
.ff-add-context-item:focus-visible {
  background: color-mix(in srgb, var(--card) 88%, transparent);
  outline: none;
}
.ff-add-context-ico {
  width: 28px;
  height: 28px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  background: color-mix(in srgb, var(--text) 88%, #111);
  color: #f8fafc;
}
.ff-add-context-ico :deep(.icon) {
  width: 14px;
  height: 14px;
  display: inline-flex;
}
.ff-add-context-ico :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
