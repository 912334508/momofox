<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import ParticleCanvas from '@/components/layout/ParticleCanvas.vue'
import { useTheme } from '@/composables/useTheme'

/** 全局应用主题，保证登录页弹窗与主站一致 */
useTheme()

const { t } = useI18n()
const route = useRoute()
const showParticles = computed(() => !route.meta.hideParticles)

watchEffect(() => {
  document.title = t('common.brand')
})
</script>

<template>
  <ParticleCanvas v-if="showParticles" />
  <RouterView />
</template>
