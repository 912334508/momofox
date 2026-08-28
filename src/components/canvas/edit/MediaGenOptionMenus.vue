<script setup lang="ts">
/**
 * 图片类节点 · 风格库 / 模型 / 清晰度+比例 弹窗
 * character / scene / image / prop 共用
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  CHARACTER_RATIO_OPTIONS,
  CHARACTER_RESOLUTIONS,
  CHARACTER_STYLE_CATS,
  filterCharacterStyles,
  type CharacterStyleCat,
} from '@/data/mock/character-gen-presets'
import CanvasModelPicker from '@/components/canvas/edit/CanvasModelPicker.vue'
import type { CanvasModelOption } from '@/types/canvas'

type MenuKey = 'style' | 'ratio' | null

const props = defineProps<{
  styleLabel: string
  model: string
  ratio: string
  resolution: string
  models: CanvasModelOption[]
}>()

const emit = defineEmits<{
  'update:styleLabel': [v: string]
  'update:model': [v: string]
  'update:ratio': [v: string]
  'update:resolution': [v: string]
}>()

const { t } = useI18n()

const openMenu = ref<MenuKey>(null)
const styleCat = ref<CharacterStyleCat>('all')
const styleQuery = ref('')
const showStyleSearch = ref(false)
const rootEl = ref<HTMLElement | null>(null)

const styleDisplay = computed(() => {
  const id = props.styleLabel
  if (!id) return t('canvas.characterConsole.styleLibrary')
  const key = `canvas.characterConsole.stylePresets.${id}`
  const name = t(key)
  return name === key ? id : name
})

const ratioResDisplay = computed(() => {
  const ratio =
    props.ratio === 'auto'
      ? t('canvas.characterConsole.ratios.auto')
      : props.ratio || '9:16'
  return `${ratio} · ${props.resolution || '2K'}`
})

const filteredStyles = computed(() =>
  filterCharacterStyles(styleCat.value, styleQuery.value, (id) =>
    t(`canvas.characterConsole.stylePresets.${id}`),
  ),
)

function toggle(menu: MenuKey) {
  if (openMenu.value === menu) {
    openMenu.value = null
    showStyleSearch.value = false
    return
  }
  openMenu.value = menu
  if (menu !== 'style') {
    showStyleSearch.value = false
    styleQuery.value = ''
  }
}

function pickStyle(id: string) {
  emit('update:styleLabel', id)
  openMenu.value = null
  showStyleSearch.value = false
}

function pickResolution(r: string) {
  emit('update:resolution', r)
}

function pickRatio(id: string) {
  emit('update:ratio', id)
}

function styleName(id: string) {
  return t(`canvas.characterConsole.stylePresets.${id}`)
}

function onDocPointer(ev: PointerEvent) {
  if (!openMenu.value || !rootEl.value) return
  if (rootEl.value.contains(ev.target as Node)) return
  openMenu.value = null
  showStyleSearch.value = false
}

onMounted(() => document.addEventListener('pointerdown', onDocPointer, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocPointer, true))
</script>

<template>
  <div ref="rootEl" class="ff-char-opt">
    <!-- 风格库 -->
    <div class="ff-char-opt-item">
      <button
        type="button"
        class="ff-character-pill"
        :class="{ open: openMenu === 'style' }"
        @click="toggle('style')"
      >
        <NavIcon name="style" />
        <span class="ff-char-opt-text">{{ styleDisplay }}</span>
        <NavIcon name="chevronDown" />
      </button>

      <div v-if="openMenu === 'style'" class="ff-char-style-panel" @click.stop @mousedown.stop>
        <div class="ff-char-style-head">
          <strong>{{ t('canvas.characterConsole.styleLibrary') }}</strong>
          <div class="ff-char-style-tabs">
            <button
              v-for="cat in CHARACTER_STYLE_CATS"
              :key="cat"
              type="button"
              class="ff-char-style-tab"
              :class="{ active: styleCat === cat }"
              @click="styleCat = cat"
            >
              {{ t(`canvas.characterConsole.styleCats.${cat}`) }}
            </button>
          </div>
          <button
            type="button"
            class="ff-char-style-search-btn"
            :title="t('canvas.characterConsole.styleSearch')"
            :class="{ on: showStyleSearch }"
            @click="showStyleSearch = !showStyleSearch"
          >
            <NavIcon name="search" />
          </button>
        </div>

        <input
          v-if="showStyleSearch"
          v-model="styleQuery"
          type="search"
          class="ff-char-style-search"
          :placeholder="t('canvas.characterConsole.styleSearch')"
        />

        <div class="ff-char-style-body">
          <div class="ff-char-style-grid">
            <button
              v-for="s in filteredStyles"
              :key="s.id"
              type="button"
              class="ff-char-style-card"
              :class="{ active: styleLabel === s.id }"
              @click="pickStyle(s.id)"
            >
              <img :src="s.thumb" :alt="styleName(s.id)" />
              <span class="ff-char-style-label">{{ styleName(s.id) }}</span>
            </button>
          </div>
          <p v-if="!filteredStyles.length" class="ff-char-opt-empty">
            {{ t('canvas.characterConsole.noStyles') }}
          </p>
        </div>
      </div>
    </div>

    <!-- 模型 -->
    <CanvasModelPicker
      :model="model"
      :models="models"
      @update:model="emit('update:model', $event)"
    />

    <!-- 清晰度 + 比例 -->
    <div class="ff-char-opt-item">
      <button
        type="button"
        class="ff-character-pill ff-char-opt-ratio"
        :class="{ open: openMenu === 'ratio' }"
        @click="toggle('ratio')"
      >
        <span class="ff-char-opt-text">{{ ratioResDisplay }}</span>
        <NavIcon name="chevronDown" />
      </button>

      <div v-if="openMenu === 'ratio'" class="ff-char-ratio-panel" @click.stop @mousedown.stop>
        <div class="ff-char-opt-title">{{ t('canvas.characterConsole.clarity') }}</div>
        <div class="ff-char-res-row">
          <button
            v-for="r in CHARACTER_RESOLUTIONS"
            :key="r"
            type="button"
            class="ff-char-res-btn"
            :class="{ active: resolution === r }"
            @click="pickResolution(r)"
          >
            {{ r }}
          </button>
        </div>

        <div class="ff-char-opt-title">{{ t('canvas.characterConsole.ratioTitle') }}</div>
        <div class="ff-char-ratio-grid">
          <button
            v-for="r in CHARACTER_RATIO_OPTIONS"
            :key="r.id"
            type="button"
            class="ff-char-ratio-btn"
            :class="{ active: ratio === r.id }"
            @click="pickRatio(r.id)"
          >
            <span class="ff-char-ratio-shape" :data-shape="r.shape" aria-hidden="true" />
            <span>{{
              r.id === 'auto' ? t('canvas.characterConsole.ratios.auto') : r.id
            }}</span>
            <i v-if="ratio === r.id" class="ff-char-ratio-check" aria-hidden="true">✓</i>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ff-char-opt {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.ff-char-opt-item {
  position: relative;
  flex: 0 1 auto;
  min-width: 0;
}
.ff-character-pill {
  position: relative;
  height: 34px;
  max-width: 180px;
  padding: 0 8px;
  border: 0;
  border-radius: 10px;
  color: #27272a;
  background: transparent;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font: inherit;
  cursor: pointer;
}
.ff-character-pill:hover,
.ff-character-pill.open {
  background: #f4f4f5;
}
.ff-char-opt-text {
  max-width: 120px;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ff-char-opt-ratio {
  max-width: 128px;
}
.ff-character-pill :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
  flex-shrink: 0;
}
.ff-character-pill :deep(.icon:last-child) {
  width: 12px;
  height: 12px;
  opacity: 0.55;
}
.ff-character-pill :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}

/* —— 共用面板 —— */
.ff-char-style-panel,
.ff-char-ratio-panel {
  position: absolute;
  left: 0;
  bottom: calc(100% + 10px);
  z-index: 40;
  border-radius: 18px;
  background: color-mix(in srgb, var(--sidebar-bg, #1e2330) 94%, var(--bg, #0b0d12));
  border: 1px solid var(--border, #3f4654);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(16px);
  color: var(--text, #f4f4f5);
}
:root:not([data-theme='dark']) .ff-char-style-panel,
:root:not([data-theme='dark']) .ff-char-ratio-panel {
  background: #fff;
  border-color: #e4e4e7;
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.14);
  color: #18181b;
}

/* 风格库 */
.ff-char-style-panel {
  display: flex;
  flex-direction: column;
  width: min(720px, calc(100vw - 24px));
  height: min(420px, 62vh);
  max-height: min(420px, 62vh);
  overflow: hidden;
  padding: 14px;
  box-sizing: border-box;
}
.ff-char-style-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  flex-shrink: 0;
}
.ff-char-style-head strong {
  font-size: 15px;
  font-weight: 650;
  flex-shrink: 0;
}
.ff-char-style-tabs {
  display: flex;
  gap: 6px;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
}
.ff-char-style-tab {
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
  background: color-mix(in srgb, var(--card, #2a3140) 80%, transparent);
  color: var(--text2, #a1a1aa);
}
:root:not([data-theme='dark']) .ff-char-style-tab {
  background: #f4f4f5;
  color: #52525b;
}
.ff-char-style-tab.active {
  background: #fff;
  color: #18181b;
  font-weight: 600;
}
:root:not([data-theme='dark']) .ff-char-style-tab.active {
  background: #18181b;
  color: #fff;
}
.ff-char-style-search-btn {
  width: 32px;
  height: 32px;
  border: 1px solid var(--border, #3f4654);
  border-radius: 999px;
  background: transparent;
  color: inherit;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
}
.ff-char-style-search-btn.on {
  border-color: var(--primary);
  color: #a78bfa;
}
.ff-char-style-search-btn :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
}
.ff-char-style-search-btn :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
.ff-char-style-search {
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 10px;
  border: 1px solid var(--border, #3f4654);
  border-radius: 10px;
  padding: 8px 10px;
  font: inherit;
  font-size: 13px;
  outline: none;
  background: transparent;
  color: inherit;
  flex-shrink: 0;
}
.ff-char-style-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}
.ff-char-style-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
  align-items: start;
}
@media (max-width: 720px) {
  .ff-char-style-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.ff-char-style-card {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  height: auto;
  border: 2px solid transparent;
  border-radius: 12px;
  overflow: hidden;
  padding: 0;
  cursor: pointer;
  background: #1a1d26;
  box-sizing: border-box;
  /* 避免 button 默认 inline-flex/min-content 被长文案撑开 */
  min-width: 0;
  min-height: 0;
}
.ff-char-style-card img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  pointer-events: none;
}
.ff-char-style-card.active {
  border-color: var(--primary);
  box-shadow: 0 0 0 1px var(--primary);
}
.ff-char-style-label {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1;
  box-sizing: border-box;
  height: 44px;
  padding: 12px 6px 8px;
  font-size: 11px;
  font-weight: 650;
  line-height: 1.25;
  text-align: center;
  color: #fff;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.72), transparent);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  word-break: break-word;
}

/* 模型：见 CanvasModelPicker */

/* 清晰度 + 比例 */
.ff-char-ratio-panel {
  width: min(320px, calc(100vw - 24px));
  padding: 14px;
}
.ff-char-opt-title {
  padding: 4px 8px 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text2, #a1a1aa);
}
.ff-char-res-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 14px;
}
.ff-char-res-btn {
  height: 40px;
  border: 1.5px solid transparent;
  border-radius: 12px;
  background: color-mix(in srgb, var(--card, #2a3140) 90%, transparent);
  color: inherit;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
:root:not([data-theme='dark']) .ff-char-res-btn {
  background: #f4f4f5;
}
.ff-char-res-btn.active {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 14%, transparent);
}
.ff-char-ratio-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}
.ff-char-ratio-btn {
  position: relative;
  height: 68px;
  border: 1.5px solid transparent;
  border-radius: 12px;
  background: color-mix(in srgb, var(--card, #2a3140) 90%, transparent);
  color: inherit;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  padding: 6px 4px;
}
:root:not([data-theme='dark']) .ff-char-ratio-btn {
  background: #f4f4f5;
}
.ff-char-ratio-btn.active {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 14%, transparent);
}
.ff-char-ratio-shape {
  width: 22px;
  height: 14px;
  border: 1.6px solid currentColor;
  border-radius: 3px;
  opacity: 0.85;
}
.ff-char-ratio-shape[data-shape='auto'] {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  border-style: dashed;
}
.ff-char-ratio-shape[data-shape='landscape'] {
  width: 22px;
  height: 12px;
}
.ff-char-ratio-shape[data-shape='ultrawide'] {
  width: 26px;
  height: 10px;
}
.ff-char-ratio-shape[data-shape='portrait'] {
  width: 12px;
  height: 20px;
}
.ff-char-ratio-shape[data-shape='classic'] {
  width: 18px;
  height: 14px;
}
.ff-char-ratio-shape[data-shape='tall'] {
  width: 14px;
  height: 18px;
}
.ff-char-ratio-shape[data-shape='square'] {
  width: 16px;
  height: 16px;
}
.ff-char-ratio-check {
  position: absolute;
  top: 4px;
  right: 6px;
  font-size: 11px;
  font-style: normal;
  color: var(--primary);
  font-weight: 700;
}
.ff-char-opt-empty {
  margin: 0;
  min-height: 100%;
  display: grid;
  place-items: center;
  text-align: center;
  font-size: 12px;
  color: var(--text2, #a1a1aa);
}

:root[data-theme='dark'] .ff-character-pill {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-character-pill:hover,
:root[data-theme='dark'] .ff-character-pill.open {
  background: #2a3140;
}
</style>
