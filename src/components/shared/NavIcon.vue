<script setup lang="ts">
import { ICONS } from '@/constants/icons'

/** 导航图标组件 — 渲染 SVG 线性图标 */
defineProps<{
  name: string
  bounce?: boolean
}>()
</script>

<template>
  <span class="icon" :class="{ bounce }" v-html="ICONS[name]" />
</template>
