<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import CanvasBoard from '@/components/canvas/CanvasBoard.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import LocaleSwitcher from '@/components/shared/LocaleSwitcher.vue'
import { useTheme } from '@/composables/useTheme'
import { useCanvasDocument } from '@/composables/useCanvasDocument'

const { t } = useI18n()
const router = useRouter()
const { themeIconKey, toggleTheme } = useTheme()
const canvas = useCanvasDocument()

const title = computed({
  get: () => canvas.doc.value?.title ?? '',
  set: (v: string) => canvas.setTitle(v),
})

onMounted(async () => {
  await canvas.load()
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
</script>

<template>
  <div class="ff-canvas-page">
    <header class="ff-canvas-top">
      <div class="ff-top-left">
        <button type="button" class="ff-ghost" :title="t('common.backHome')" @click="goHome">
          <NavIcon name="back" />
        </button>
        <input
          v-model="title"
          class="ff-title"
          :placeholder="t('canvas.untitled')"
          @blur="onTitleBlur"
        />
        <span class="ff-saved">{{ t('canvas.savedLocal') }}</span>
      </div>
      <div class="ff-top-right">
        <button type="button" class="ff-chip" @click="openChat">
          {{ t('canvas.openChat') }}
        </button>
        <LocaleSwitcher />
        <button type="button" class="ff-ghost" @click="onThemeClick">
          <NavIcon :name="themeIconKey" />
        </button>
      </div>
    </header>
    <main class="ff-canvas-main">
      <div v-if="canvas.loading.value" class="ff-loading">{{ t('common.loading') }}</div>
      <CanvasBoard v-else-if="canvas.doc.value" />
      <div v-else class="ff-loading">{{ t('canvas.emptyHint') }}</div>
    </main>
  </div>
</template>

<style scoped>
.ff-canvas-page {
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--bg, #090a0f);
  color: var(--text, #fff);
}
.ff-canvas-top {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border, rgba(255, 255, 255, 0.08));
  background: color-mix(in srgb, var(--bg, #090a0f) 80%, transparent);
  backdrop-filter: blur(10px);
  z-index: 5;
}
.ff-top-left,
.ff-top-right {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.ff-title {
  border: none;
  outline: none;
  background: transparent;
  color: var(--text, #fff);
  font-size: 15px;
  font-weight: 600;
  min-width: 120px;
  max-width: 280px;
}
.ff-saved {
  font-size: 12px;
  color: var(--text3, rgba(255, 255, 255, 0.45));
  white-space: nowrap;
}
.ff-ghost {
  border: none;
  background: transparent;
  color: var(--text, #fff);
  width: 36px;
  height: 36px;
  border-radius: 10px;
  cursor: pointer;
  display: grid;
  place-items: center;
}
.ff-ghost:hover {
  background: var(--card, rgba(255, 255, 255, 0.06));
}
.ff-chip {
  border: 1px solid var(--border, rgba(255, 255, 255, 0.1));
  background: var(--card, rgba(255, 255, 255, 0.06));
  color: var(--text, #fff);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12px;
  cursor: pointer;
}
.ff-canvas-main {
  flex: 1;
  min-height: 0;
  position: relative;
}
.ff-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--text2, #94a3b8);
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
  min-width: 96px;
  padding: 4px 8px;
  font-size: 12px;
}
</style>
