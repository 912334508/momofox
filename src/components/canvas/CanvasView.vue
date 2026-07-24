<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import CanvasShell from '@/components/canvas/CanvasShell.vue'
import { useCanvasDocument } from '@/composables/useCanvasDocument'

const { t } = useI18n()
const canvas = useCanvasDocument()

onMounted(async () => {
  await canvas.load()
})
</script>

<template>
  <div class="ff-canvas-page">
    <div v-if="canvas.loading.value" class="ff-loading">{{ t('common.loading') }}</div>
    <CanvasShell v-else-if="canvas.doc.value" />
    <div v-else class="ff-loading">{{ t('canvas.emptyHint') }}</div>
  </div>
</template>

<style scoped>
.ff-canvas-page {
  position: relative;
  height: 100vh;
  height: 100dvh;
  background: var(--bg, #f3f4f6);
  color: var(--text);
  overflow: hidden;
}
.ff-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--text2);
}
</style>
