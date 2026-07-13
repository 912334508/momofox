<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { navigationService, profileService } from '@/api'
import { useTheme } from '@/composables/useTheme'
import { useNavigation } from '@/composables/useNavigation'
import type { NavItem, PanelId } from '@/types'

import ParticleCanvas from '@/components/layout/ParticleCanvas.vue'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import CreatePanel from '@/components/panels/CreatePanel.vue'
import ExamplesPanel from '@/components/panels/ExamplesPanel.vue'
import AssetsPanel from '@/components/panels/AssetsPanel.vue'
import CommunityPanel from '@/components/panels/CommunityPanel.vue'
import ChatPanel from '@/components/panels/ChatPanel.vue'
import PricingPanel from '@/components/panels/PricingPanel.vue'
import ProfilePanel from '@/components/panels/ProfilePanel.vue'

/** 主题管理 */
const { themeIconKey, toggleTheme } = useTheme()

/** 导航数据（从 mock JSON / 后期 API 加载） */
const navItems = ref<NavItem[]>([])
const profileAvatar = ref('')

/** 面板导航状态 */
const { currentPanel, mainNav, navListRef, bounceIconId, switchPanel, panelClass, scrollNavToCenter } =
  useNavigation(navItems)

onMounted(async () => {
  navItems.value = await navigationService.getNavItems()
  const profile = await profileService.getProfile()
  profileAvatar.value = profile.avatar
  scrollNavToCenter('create')
})

/** 面板组件映射 — 新增面板只需在此注册 */
const panelMap: Record<PanelId, object> = {
  create: CreatePanel,
  examples: ExamplesPanel,
  assets: AssetsPanel,
  community: CommunityPanel,
  chat: ChatPanel,
  pricing: PricingPanel,
  profile: ProfilePanel,
}

const panelIds: PanelId[] = ['create', 'examples', 'assets', 'community', 'chat', 'pricing', 'profile']
</script>

<template>
  <ParticleCanvas />

  <div class="app">
    <AppSidebar
      v-model:nav-list-ref="navListRef"
      :main-nav="mainNav"
      :current-panel="currentPanel"
      :bounce-icon-id="bounceIconId"
      :profile-avatar="profileAvatar"
      :theme-icon-key="themeIconKey"
      @switch="switchPanel"
      @toggle-theme="toggleTheme"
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
