<script setup lang="ts">
import type { StudioPanelId } from '@/types'
import { useStudioNavigation } from '@/composables/useStudioNavigation'
import StudioSidebar from '@/components/layout/StudioSidebar.vue'
import ProjectsPanel from '@/components/studio/ProjectsPanel.vue'
import AssetsPanel from '@/components/studio/AssetsPanel.vue'

/** 创作工作台视图 — 左侧导航 + 项目库 / 资产库页面 */
defineProps<{
  themeIconKey: string
}>()

const emit = defineEmits<{
  back: []
  toggleTheme: [x: number, y: number]
}>()

const { currentPanel, bounceIconId, switchPanel, panelClass } = useStudioNavigation()

const panelMap: Record<StudioPanelId, object> = {
  projects: ProjectsPanel,
  assets: AssetsPanel,
}

const panelIds: StudioPanelId[] = ['projects', 'assets']
</script>

<template>
  <div class="app">
    <StudioSidebar
      :current-panel="currentPanel"
      :bounce-icon-id="bounceIconId"
      :theme-icon-key="themeIconKey"
      @switch="switchPanel"
      @back="emit('back')"
      @toggle-theme="(x, y) => emit('toggleTheme', x, y)"
    />

    <main class="main">
      <div class="content">
        <section
          v-for="id in panelIds"
          :key="id"
          class="panel"
          :class="panelClass(id)"
          :data-panel="id"
        >
          <component :is="panelMap[id]" />
        </section>
      </div>
    </main>
  </div>
</template>
