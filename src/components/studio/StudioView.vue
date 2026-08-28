<script setup lang="ts">
import type { StudioPanelId } from '@/types'
import { useStudioNavigation } from '@/composables/useStudioNavigation'
import StudioTopNav from '@/components/layout/StudioTopNav.vue'
import ProjectsPanel from '@/components/studio/ProjectsPanel.vue'
import AssetsPanel from '@/components/studio/AssetsPanel.vue'

/** 创作工作台视图 — 顶栏导航 + 项目库 / 资产库（与首页布局统一） */
defineProps<{
  themeIconKey: string
}>()

const emit = defineEmits<{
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
  <div class="app app--topnav studio-app">
    <div class="home-bg-layer" aria-hidden="true">
      <div class="home-bg-fluid-flow" />
      <div class="home-bg-fluid-flow alt" />
      <div class="home-bg-fluid-blob a" />
      <div class="home-bg-fluid-blob b" />
      <div class="home-bg-fluid-blob c" />
    </div>

    <StudioTopNav
      :current-panel="currentPanel"
      :bounce-icon-id="bounceIconId"
      :theme-icon-key="themeIconKey"
      @switch="switchPanel"
      @toggle-theme="(x, y) => emit('toggleTheme', x, y)"
    />

    <main class="main main--topnav">
      <div class="content">
        <section
          v-for="id in panelIds"
          :key="id"
          class="panel studio-panel"
          :class="panelClass(id)"
          :data-panel="id"
        >
          <div class="studio-v2">
            <component :is="panelMap[id]" />
          </div>
        </section>
      </div>
    </main>
  </div>
</template>
