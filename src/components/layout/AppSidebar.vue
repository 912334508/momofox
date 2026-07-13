<script setup lang="ts">
import type { PanelId } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 侧边栏组件 — 主导航 + 底部头像/主题切换 */
defineProps<{
  mainNav: { id: PanelId; icon: string; label: string }[]
  currentPanel: PanelId
  bounceIconId: PanelId | null
  profileAvatar: string
  themeIconKey: string
}>()

const emit = defineEmits<{
  switch: [id: PanelId]
  toggleTheme: [x: number, y: number]
}>()

/** 导航列表 DOM 引用，供父组件居中滚动 */
const navListRef = defineModel<HTMLElement | null>('navListRef', { default: null })

function onThemeClick(e: MouseEvent) {
  emit('toggleTheme', e.clientX, e.clientY)
}
</script>

<template>
  <div class="sidebar-wrap">
    <aside class="sidebar sidebar-main">
      <nav ref="navListRef" class="nav-list">
        <div
          v-for="item in mainNav"
          :key="item.id"
          class="nav-item"
          :class="{ active: currentPanel === item.id }"
          @click="emit('switch', item.id)"
        >
          <NavIcon :name="item.icon" :bounce="bounceIconId === item.id" />
          <span class="label">{{ item.label }}</span>
        </div>
      </nav>
    </aside>

    <aside class="sidebar sidebar-sub">
      <div
        class="nav-item nav-profile"
        :class="{ active: currentPanel === 'profile' }"
        @click="emit('switch', 'profile')"
      >
        <img class="avatar" :src="profileAvatar" alt="我的" />
      </div>
      <div class="nav-item nav-theme" @click="onThemeClick">
        <NavIcon :name="themeIconKey" />
      </div>
    </aside>
  </div>
</template>
