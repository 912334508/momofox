<script setup lang="ts">
import { useTheme } from '@/composables/useTheme'
import StudioView from '@/components/studio/StudioView.vue'

/** 创作工作台独立页面 — 可在新标签页打开 */
const { themeIconKey, toggleTheme } = useTheme()
</script>

<template>
  <StudioView
    :theme-icon-key="themeIconKey"
    @toggle-theme="toggleTheme"
  />
</template>
