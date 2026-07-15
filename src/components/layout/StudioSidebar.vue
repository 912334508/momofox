<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { StudioPanelId } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'
import { STUDIO_NAV } from '@/composables/useStudioNavigation'

/** 创作工作台侧边栏 — 项目库 / 资产库，样式与首页一致 */
defineProps<{
  currentPanel: StudioPanelId
  bounceIconId: StudioPanelId | null
  themeIconKey: string
}>()

const emit = defineEmits<{
  switch: [id: StudioPanelId]
  back: []
  toggleTheme: [x: number, y: number]
}>()

const { t } = useI18n()

function onThemeClick(e: MouseEvent) {
  emit('toggleTheme', e.clientX, e.clientY)
}
</script>

<template>
  <div class="sidebar-wrap">
    <aside class="sidebar sidebar-main">
      <nav class="nav-list">
        <div
          v-for="item in STUDIO_NAV"
          :key="item.id"
          class="nav-item"
          :class="{ active: currentPanel === item.id }"
          @click="emit('switch', item.id)"
        >
          <NavIcon :name="item.icon" :bounce="bounceIconId === item.id" />
          <span class="label">{{ t(`studio.${item.id}`) }}</span>
        </div>
      </nav>
    </aside>

    <aside class="sidebar sidebar-sub">
      <div class="nav-item nav-theme" :title="t('common.backHome')" @click="emit('back')">
        <NavIcon name="back" />
      </div>
      <div class="nav-item nav-theme" @click="onThemeClick">
        <NavIcon :name="themeIconKey" />
      </div>
    </aside>
  </div>
</template>
