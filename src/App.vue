<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ParticleCanvas from '@/components/layout/ParticleCanvas.vue'
import { useTheme } from '@/composables/useTheme'

/** 全局应用主题，保证登录页弹窗与主站一致 */
useTheme()

const route = useRoute()
const showParticles = computed(() => !route.meta.hideParticles)
</script>

<template>
  <ParticleCanvas v-if="showParticles" />
  <RouterView />
</template>
