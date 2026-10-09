<script setup lang="ts">
import { onMounted, provide, ref } from 'vue'
import { navigationService, profileService } from '@/api'
import { useTheme } from '@/composables/useTheme'
import { useNavigation } from '@/composables/useNavigation'
import { HOME_PANEL_SWITCH_KEY, PROFILE_SYNC_KEY } from '@/constants/homePanel'
import { useBlockBrowserBack } from '@/composables/useBlockBrowserBack'
import type { NavItem, PanelId, UserProfile } from '@/types'

import AppTopNav from '@/components/layout/AppTopNav.vue'
import CreatePanel from '@/components/panels/CreatePanel.vue'
import ExamplesPanel from '@/components/panels/ExamplesPanel.vue'
import CommunityPanel from '@/components/panels/CommunityPanel.vue'
import ChatPanel from '@/components/panels/ChatPanel.vue'
import PricingPanel from '@/components/panels/PricingPanel.vue'
import ProfilePanel from '@/components/panels/ProfilePanel.vue'

/** 首页视图 — 顶栏导航 + 各功能面板 */
const { themeIconKey, toggleTheme } = useTheme()

const navItems = ref<NavItem[]>([])
const profileAvatar = ref('')

const { currentPanel, mainNav, navListRef, bounceIconId, switchPanel, panelClass, scrollNavToCenter } =
  useNavigation(navItems)

provide(HOME_PANEL_SWITCH_KEY, switchPanel)

function syncProfile(profile: UserProfile) {
  profileAvatar.value = profile.avatar
}

provide(PROFILE_SYNC_KEY, syncProfile)

useBlockBrowserBack('home')

onMounted(async () => {
  navItems.value = await navigationService.getNavItems()
  const profile = await profileService.getProfile()
  syncProfile(profile)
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
  <div class="app app--topnav">
    <div class="home-bg-layer" aria-hidden="true">
      <div class="home-bg-fluid-flow" />
      <div class="home-bg-fluid-flow alt" />
      <div class="home-bg-fluid-blob a" />
      <div class="home-bg-fluid-blob b" />
      <div class="home-bg-fluid-blob c" />
    </div>

    <AppTopNav
      v-model:nav-list-ref="navListRef"
      :main-nav="mainNav"
      :current-panel="currentPanel"
      :bounce-icon-id="bounceIconId"
      :profile-avatar="profileAvatar"
      :theme-icon-key="themeIconKey"
      @switch="switchPanel"
      @toggle-theme="toggleTheme"
    />

    <main class="main main--topnav">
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
