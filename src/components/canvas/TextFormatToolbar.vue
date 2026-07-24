<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  TEXT_CARD_COLOR_PRESETS,
  TEXT_TOOLBAR_ITEMS,
  type TextToolbarActionId,
} from '@/canvas/textToolbar'
import type { CanvasTextStyle } from '@/types/canvas'

const props = defineProps<{
  textStyle: CanvasTextStyle
  cardColor?: string | null
  bulletActive?: boolean
  numberActive?: boolean
  boldActive?: boolean
  italicActive?: boolean
  /** node：节点浮层全套；fullscreen：图二顶栏仅格式项 */
  variant?: 'node' | 'fullscreen'
}>()

const emit = defineEmits<{
  action: [id: TextToolbarActionId]
  pickColor: [color: string | null]
}>()

const { t } = useI18n()
const colorOpen = ref(false)
const presets = TEXT_CARD_COLOR_PRESETS

const items = computed(() => {
  if (props.variant === 'fullscreen') {
    return TEXT_TOOLBAR_ITEMS.filter((item) => item.inFullscreen)
  }
  return TEXT_TOOLBAR_ITEMS
})

const bare = computed(() => props.variant === 'fullscreen')

const swatchStyle = computed(() => ({
  background: props.cardColor || '#ffffff',
}))

function isActive(
  item: (typeof TEXT_TOOLBAR_ITEMS)[number],
) {
  if (item.blockStyle) return item.blockStyle === props.textStyle
  if (item.id === 'bullet') return !!props.bulletActive
  if (item.id === 'number') return !!props.numberActive
  if (item.id === 'bold') return !!props.boldActive
  if (item.id === 'italic') return !!props.italicActive
  if (item.id === 'color') return colorOpen.value
  return false
}

function onItemClick(id: TextToolbarActionId) {
  if (id === 'color') {
    colorOpen.value = !colorOpen.value
    return
  }
  colorOpen.value = false
  emit('action', id)
}

function pickColor(color: string | null) {
  emit('pickColor', color)
  colorOpen.value = false
}

function isPresetActive(color: string | null) {
  if (color == null) return !props.cardColor
  return (props.cardColor || '').toLowerCase() === color.toLowerCase()
}

function onDocPointerDown(ev: PointerEvent) {
  const el = ev.target as HTMLElement | null
  if (!el?.closest?.('.ff-text-toolbar')) colorOpen.value = false
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', onDocPointerDown, true)
}
onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', onDocPointerDown, true)
})
</script>

<template>
  <div
    class="ff-text-toolbar nodrag nopan"
    :class="{ bare }"
    role="toolbar"
    :aria-label="t('canvas.textToolbar.label')"
  >
    <template v-for="item in items" :key="item.id">
      <div v-if="item.id === 'color'" class="ff-tb-color-wrap">
        <button
          type="button"
          class="ff-tb-btn is-color"
          :class="{ active: isActive(item) }"
          :title="t(`canvas.textToolbar.${item.titleKey}`)"
          :aria-expanded="colorOpen"
          @click.stop="onItemClick('color')"
        >
          <span class="ff-tb-swatch" :style="swatchStyle" />
        </button>
        <div v-if="colorOpen" class="ff-tb-color-panel" role="listbox" :aria-label="t('canvas.textToolbar.color')">
          <button
            v-for="(c, i) in presets"
            :key="c ?? 'default'"
            type="button"
            class="ff-tb-color-chip"
            :class="{ active: isPresetActive(c), 'is-default': c == null }"
            :style="c ? { background: c } : undefined"
            :title="c ? c : t('canvas.textToolbar.colorDefault')"
            role="option"
            :aria-selected="isPresetActive(c)"
            @click.stop="pickColor(c)"
          >
            <span v-if="c == null" class="ff-tb-color-default-mark">⌀</span>
          </button>
        </div>
      </div>
      <button
        v-else
        type="button"
        class="ff-tb-btn"
        :class="{
          active: isActive(item),
          'is-bold': item.id === 'bold',
          'is-italic': item.id === 'italic',
        }"
        :title="t(`canvas.textToolbar.${item.titleKey}`)"
        @click.stop="onItemClick(item.id)"
      >
        <NavIcon v-if="item.icon" :name="item.icon" />
        <span v-else>{{ item.label }}</span>
      </button>
      <span v-if="item.sepAfter" class="ff-tb-sep" aria-hidden="true" />
    </template>
  </div>
</template>

<style scoped>
.ff-text-toolbar {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 6px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 92%, transparent);
  backdrop-filter: blur(16px);
  box-shadow: 0 10px 28px var(--shadow);
  white-space: nowrap;
}
.ff-text-toolbar.bare {
  padding: 0;
  border: none;
  background: transparent;
  box-shadow: none;
  backdrop-filter: none;
}
.ff-tb-color-wrap {
  position: relative;
  display: grid;
  place-items: center;
}
.ff-tb-btn {
  min-width: 30px;
  height: 30px;
  padding: 0 7px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--text2);
  cursor: pointer;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 650;
  line-height: 1;
}
.ff-tb-btn:hover {
  background: var(--card);
  color: var(--text);
}
.ff-tb-btn.active {
  background: color-mix(in srgb, var(--text) 14%, transparent);
  color: var(--text);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 10%, transparent);
}
.ff-tb-btn.is-bold {
  font-weight: 800;
}
.ff-tb-btn.is-italic {
  font-style: italic;
  font-family: Georgia, 'Times New Roman', serif;
}
.ff-tb-btn.is-color {
  padding: 0;
  width: 30px;
}
.ff-tb-btn :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
}
.ff-tb-btn :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ff-tb-swatch {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--text) 20%, transparent);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.08);
}
.ff-tb-color-panel {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 10px);
  transform: translateX(-50%);
  display: grid;
  grid-template-columns: repeat(6, 22px);
  gap: 8px;
  padding: 10px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 94%, transparent);
  backdrop-filter: blur(16px);
  box-shadow: 0 12px 28px var(--shadow);
  z-index: 12;
}
.ff-tb-color-chip {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--text) 18%, transparent);
  padding: 0;
  cursor: pointer;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--card) 80%, transparent);
}
.ff-tb-color-chip.is-default {
  background:
    linear-gradient(135deg, transparent 46%, color-mix(in srgb, var(--text) 35%, transparent) 48%, color-mix(in srgb, var(--text) 35%, transparent) 52%, transparent 54%),
    color-mix(in srgb, var(--card) 70%, #888);
}
.ff-tb-color-chip:hover {
  transform: scale(1.08);
}
.ff-tb-color-chip.active {
  box-shadow:
    0 0 0 2px var(--sidebar-bg),
    0 0 0 3.5px color-mix(in srgb, var(--text) 55%, transparent);
}
.ff-tb-color-default-mark {
  font-size: 11px;
  line-height: 1;
  color: var(--text2);
  opacity: 0.85;
}
.ff-tb-sep {
  width: 1px;
  height: 16px;
  margin: 0 4px;
  background: var(--border);
  flex-shrink: 0;
}
</style>
