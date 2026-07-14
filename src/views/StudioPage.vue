<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useTheme } from '@/composables/useTheme'
import StudioView from '@/components/studio/StudioView.vue'

/** 创作工作台独立页面 — 可在新标签页打开 */
const router = useRouter()
const { themeIconKey, toggleTheme } = useTheme()

function goHome() {
  if (window.opener) {
    window.close()
    return
  }
  router.push({ name: 'home' })
}
</script>

<template>
  <StudioView
    :theme-icon-key="themeIconKey"
    @back="goHome"
    @toggle-theme="toggleTheme"
  />
</template>
