<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { StudioPanelId } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'
import { STUDIO_NAV } from '@/composables/useStudioNavigation'

defineProps<{
  currentPanel: StudioPanelId
  bounceIconId: StudioPanelId | null
  themeIconKey: string
}>()

const emit = defineEmits<{
  switch: [id: StudioPanelId]
  toggleTheme: [x: number, y: number]
}>()

const { t } = useI18n()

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

    <nav class="site-menu">
      <button
        v-for="item in STUDIO_NAV"
        :key="item.id"
        type="button"
        class="menu-link"
        :class="{ active: currentPanel === item.id }"
        :title="t(`studio.${item.id}`)"
        @click="emit('switch', item.id)"
      >
        <NavIcon :name="item.icon" :bounce="bounceIconId === item.id" />
        <span>{{ t(`studio.${item.id}`) }}</span>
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
    </div>
  </header>
</template>
