<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { navigationService, profileService } from '@/api'
import { useTheme } from '@/composables/useTheme'
import { useNavigation } from '@/composables/useNavigation'
import type { NavItem, PanelId } from '@/types'

import AppSidebar from '@/components/layout/AppSidebar.vue'
import CreatePanel from '@/components/panels/CreatePanel.vue'
import ExamplesPanel from '@/components/panels/ExamplesPanel.vue'
import CommunityPanel from '@/components/panels/CommunityPanel.vue'
import ChatPanel from '@/components/panels/ChatPanel.vue'
import PricingPanel from '@/components/panels/PricingPanel.vue'
import ProfilePanel from '@/components/panels/ProfilePanel.vue'

/** 首页视图 — 侧边栏 + 各功能面板 */
const { themeIconKey, toggleTheme } = useTheme()

const navItems = ref<NavItem[]>([])
const profileAvatar = ref('')

const { currentPanel, mainNav, navListRef, bounceIconId, switchPanel, panelClass, scrollNavToCenter } =
  useNavigation(navItems)

onMounted(async () => {
  navItems.value = await navigationService.getNavItems()
  const profile = await profileService.getProfile()
  profileAvatar.value = profile.avatar
  scrollNavToCenter('create')
})

const panelMap: Record<PanelId, object> = {
  create: CreatePanel,
  examples: ExamplesPanel,
  community: CommunityPanel,
  chat: ChatPanel,
  pricing: PricingPanel,
  profile: ProfilePanel,
}

const panelIds: PanelId[] = ['create', 'examples', 'community', 'chat', 'pricing', 'profile']
</script>

<template>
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
