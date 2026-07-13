<script setup lang="ts">
import { ref } from 'vue'
import { useParticles } from '@/composables/useParticles'

/** 背景粒子 Canvas — 与原型一致的浮动粒子效果 */
const canvasRef = ref<HTMLCanvasElement | null>(null)
useParticles(canvasRef)
</script>

<template>
  <canvas id="particles" ref="canvasRef" />
</template>
