<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PanelId } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'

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

const { t } = useI18n()

const navListRef = defineModel<HTMLElement | null>('navListRef', { default: null })

function onThemeClick(e: MouseEvent) {
  emit('toggleTheme', e.clientX, e.clientY)
}
</script>

<template>
  <header class="home-site-header">
    <a class="site-brand" href="/" :title="t('common.brand')" :aria-label="t('common.brand')">
      <div class="brand-mark">P</div>
      <span class="brand-title">{{ t('common.brand') }}</span>
    </a>

    <nav ref="navListRef" class="site-menu">
      <button
        v-for="item in mainNav"
        :key="item.id"
        type="button"
        class="menu-link"
        :class="{ active: currentPanel === item.id }"
        :title="t(`navTitle.${item.id}`)"
        @click="emit('switch', item.id)"
      >
        <NavIcon :name="item.icon" :bounce="bounceIconId === item.id" />
        <span>{{ t(`nav.${item.id}`) }}</span>
      </button>
    </nav>

    <div class="site-user-actions">
      <button
        type="button"
        class="icon-button nav-theme"
        :title="t('common.theme')"
        @click="onThemeClick"
      >
        <NavIcon :name="themeIconKey" />
      </button>
      <button
        type="button"
        class="user-profile-badge nav-profile"
        :class="{ active: currentPanel === 'profile' }"
        :title="t('navTitle.profile')"
        @click="emit('switch', 'profile')"
      >
        <img class="user-avatar-img" :src="profileAvatar" :alt="t('nav.profile')" />
      </button>
    </div>
  </header>
</template>
