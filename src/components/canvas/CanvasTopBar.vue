<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import LocaleSwitcher from '@/components/shared/LocaleSwitcher.vue'
import { useTheme } from '@/composables/useTheme'
import { useCanvasDocument } from '@/composables/useCanvasDocument'
import { CANVAS_ASPECT_RATIOS } from '@/types/canvas'

const { t } = useI18n()
const router = useRouter()
const { themeIconKey, toggleTheme } = useTheme()
const canvas = useCanvasDocument()

const title = computed({
  get: () => canvas.doc.value?.title ?? '',
  set: (v: string) => canvas.setTitle(v),
})

const aspectRatio = computed({
  get: () => canvas.doc.value?.aspectRatio ?? '9:16',
  set: (v: string) => {
    canvas.setAspectRatio(v)
    void canvas.persist()
  },
})

function onThemeClick(e: MouseEvent) {
  toggleTheme(e.clientX, e.clientY)
}

function goHome() {
  router.push('/')
}

function openChat() {
  window.open('/studio/free', '_blank')
}

async function onTitleBlur() {
  await canvas.persist()
}

function onStyleClick() {
  /* stub: 风格库面板后续接入 */
}

function outputCanvasJson() {
  const json = canvas.exportWorkflowJson()
  console.log('[FilmFlow Canvas JSON]\n' + json)
}
</script>

<template>
  <header class="ff-top">
    <div class="ff-top-left-wrap">
      <button
        type="button"
        class="ff-brand-name"
        :title="t('common.backHome')"
        @click="goHome"
      >
        {{ t('common.brand') }}
      </button>
      <div class="ff-top-left">
        <input
          v-model="title"
          class="ff-title"
          :placeholder="t('canvas.untitled')"
          @blur="onTitleBlur"
        />
        <span class="ff-saved">{{ t('canvas.savedLocal') }}</span>
      </div>
    </div>
    <div class="ff-top-right">
      <button
        type="button"
        class="ff-chip ff-output-json"
        :title="t('canvas.outputJson')"
        @click="outputCanvasJson"
      >
        <NavIcon name="fileText" />
        <span>{{ t('canvas.outputJson') }}</span>
      </button>
      <button type="button" class="ff-chip" @click="onStyleClick">
        <NavIcon name="style" />
        <span>{{ t('canvas.styleLibrary') }}</span>
        <NavIcon name="chevronDown" />
      </button>
      <label class="ff-chip ff-chip-select">
        <NavIcon name="aspect" />
        <select v-model="aspectRatio" :aria-label="t('canvas.aspectRatio')">
          <option v-for="r in CANVAS_ASPECT_RATIOS" :key="r" :value="r">{{ r }}</option>
        </select>
        <NavIcon name="chevronDown" />
      </label>
      <button type="button" class="ff-chip" @click="openChat">
        {{ t('canvas.openChat') }}
      </button>
      <LocaleSwitcher />
      <button type="button" class="ff-ghost" @click="onThemeClick">
        <NavIcon :name="themeIconKey" />
      </button>
    </div>
  </header>
</template>

<style scoped>
.ff-top {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  pointer-events: none;
}
.ff-top-left-wrap,
.ff-top-right {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  pointer-events: auto;
}
.ff-top-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 88%, transparent);
  backdrop-filter: blur(14px);
}
.ff-brand-name {
  border: none;
  background: var(--nav-item-active);
  padding: 0;
  cursor: pointer;
  font: inherit;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.03em;
  white-space: nowrap;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 3px 8px var(--nav-item-shadow));
  transition: transform 0.15s ease, filter 0.15s ease;
}
.ff-brand-name:hover {
  transform: scale(1.03);
  filter: drop-shadow(0 4px 12px var(--nav-item-shadow)) brightness(1.06);
}
.ff-title {
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font-size: 14px;
  font-weight: 500;
  min-width: 72px;
  max-width: 200px;
}
.ff-saved {
  font-size: 11px;
  color: var(--text3);
  white-space: nowrap;
}
.ff-ghost {
  border: none;
  background: transparent;
  color: var(--text);
  width: 34px;
  height: 34px;
  border-radius: 10px;
  cursor: pointer;
  display: grid;
  place-items: center;
}
.ff-ghost:hover {
  background: var(--card);
}
.ff-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 90%, transparent);
  backdrop-filter: blur(14px);
  color: var(--text);
  border-radius: 999px;
  padding: 7px 12px;
  font-size: 12px;
  cursor: pointer;
}
.ff-chip:hover {
  background: var(--card);
}
.ff-output-json {
  border-color: color-mix(in srgb, var(--nav-active-solid, #6366f1) 38%, var(--border));
  color: var(--nav-active-solid, #6366f1);
}
.ff-chip :deep(.icon) {
  width: 14px;
  height: 14px;
}
.ff-chip-select {
  position: relative;
  padding-right: 10px;
}
.ff-chip-select select {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  cursor: pointer;
  outline: none;
  padding-right: 2px;
}
.ff-top-right :deep(.locale-switcher) {
  width: auto;
  flex-direction: row;
  align-items: center;
  gap: 6px;
}
.ff-top-right :deep(.locale-switcher-label) {
  display: none;
}
.ff-top-right :deep(.locale-switcher-select) {
  width: auto;
  min-width: 88px;
  padding: 6px 10px;
  font-size: 12px;
  border-radius: 999px;
}
</style>
