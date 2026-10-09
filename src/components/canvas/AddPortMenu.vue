<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  kindIcon,
  type CanvasPortActionItem,
  type CanvasPortSide,
} from '@/canvas/registry'
import type { CanvasNodeKind } from '@/types/canvas'

const props = defineProps<{
  open: boolean
  kinds: readonly CanvasNodeKind[]
  actions?: readonly CanvasPortActionItem[]
  side?: CanvasPortSide
  /** 覆盖默认菜单标题 */
  titleKey?: string
  /** 锚定到 + 按钮 */
  anchorEl?: HTMLElement | null
  /** 拉线到空白时用屏幕坐标 */
  anchorPoint?: { x: number; y: number } | null
}>()

const emit = defineEmits<{
  pick: [kind: CanvasNodeKind]
  action: [id: string]
  close: []
}>()

const { t } = useI18n()
const rootRef = ref<HTMLElement | null>(null)
const pos = ref({ top: 0, left: 0 })

const title = computed(() => {
  if (props.titleKey) return t(props.titleKey)
  return props.side === 'out' ? t('canvas.params.addDownstream') : t('canvas.params.addContext')
})

const items = computed(() => [
  ...props.kinds.map((kind) => ({
    type: 'kind' as const,
    id: kind,
    icon: kindIcon(kind),
    label: t(`canvas.kind.${kind}`),
    disabled: false,
  })),
  ...(props.actions ?? []).map((action) => ({
    type: 'action' as const,
    id: action.id,
    icon: action.icon,
    label: action.label?.trim() || t(action.labelKey),
    disabled: action.disabled === true,
  })),
])

function updatePosition() {
  const menuW = rootRef.value?.offsetWidth || 160
  const menuH = rootRef.value?.offsetHeight || 96
  const gap = 4
  const preferLeft = props.side !== 'out'

  if (props.anchorPoint) {
    let left = preferLeft
      ? props.anchorPoint.x - menuW - gap
      : props.anchorPoint.x + gap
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
  let left = preferLeft ? rect.left - menuW - gap : rect.right + gap
  let top = rect.top + rect.height / 2 - menuH / 2
  if (left < 8) left = rect.right + gap
  if (left + menuW > window.innerWidth - 8) left = Math.max(8, rect.left - menuW - gap)
  if (top < 8) top = 8
  if (top + menuH > window.innerHeight - 8) {
    top = Math.max(8, window.innerHeight - menuH - 8)
  }
  pos.value = { top, left }
}

function onPick(kind: CanvasNodeKind) {
  emit('pick', kind)
  emit('close')
}

function onAction(id: string) {
  emit('action', id)
  emit('close')
}

function onDocPointerDown(ev: PointerEvent) {
  const el = ev.target as HTMLElement | null
  if (!el) return
  if (
    el.closest?.('.ff-add-port') ||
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
  () => [props.open, props.anchorEl, props.anchorPoint, props.kinds, props.side] as const,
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
      window.setTimeout(() => {
        if (!props.open) return
        window.addEventListener('pointerdown', onDocPointerDown, true)
      }, 320)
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
      v-if="open && items.length"
      ref="rootRef"
      class="ff-add-port"
      :class="[`side-${side || 'ref'}`]"
      role="menu"
      :aria-label="title"
      :style="{ top: `${pos.top}px`, left: `${pos.left}px` }"
      @click.stop
      @wheel.stop
    >
      <p class="ff-add-port-title">{{ title }}</p>
      <div class="ff-add-port-items">
        <button
          v-for="item in items"
          :key="`${item.type}-${item.id}`"
          type="button"
          class="ff-add-port-item"
          role="menuitem"
          :disabled="item.disabled"
          :title="item.label"
          @click.stop="
            item.type === 'kind'
              ? onPick(item.id as CanvasNodeKind)
              : onAction(item.id)
          "
        >
          <span class="ff-add-port-ico" aria-hidden="true">
            <NavIcon :name="item.icon" />
          </span>
          <span>{{ item.label }}</span>
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-add-port {
  position: fixed;
  z-index: 4000;
  min-width: 148px;
  max-height: min(420px, 70vh);
  overflow: auto;
  padding: 10px 10px 8px;
  border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--border) 90%, transparent);
  background: color-mix(in srgb, var(--sidebar-bg) 96%, #fff 8%);
  box-shadow: 0 12px 32px var(--shadow);
  backdrop-filter: blur(14px);
  animation: ff-add-port-in 0.14s ease;
}
.ff-add-port.side-ref::after {
  content: '';
  position: absolute;
  top: 0;
  right: -14px;
  width: 14px;
  height: 100%;
}
.ff-add-port.side-out::before {
  content: '';
  position: absolute;
  top: 0;
  left: -14px;
  width: 14px;
  height: 100%;
}
@keyframes ff-add-port-in {
  from {
    opacity: 0;
    transform: translateX(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.ff-add-port.side-out {
  animation-name: ff-add-port-in-out;
}
@keyframes ff-add-port-in-out {
  from {
    opacity: 0;
    transform: translateX(-6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.ff-add-port-title {
  margin: 0 4px 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text3);
  line-height: 1.2;
}
.ff-add-port-items {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ff-add-port-item {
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
.ff-add-port-item:hover,
.ff-add-port-item:focus-visible {
  background: color-mix(in srgb, var(--card) 88%, transparent);
  outline: none;
}
.ff-add-port-item:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.ff-add-port-ico {
  width: 28px;
  height: 28px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  background: color-mix(in srgb, var(--text) 88%, #111);
  color: #f8fafc;
}
.ff-add-port-ico :deep(.icon) {
  width: 14px;
  height: 14px;
  display: inline-flex;
}
.ff-add-port-ico :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
