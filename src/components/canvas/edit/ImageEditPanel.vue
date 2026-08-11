<script setup lang="ts">
/** 兼容入口 → 图片类通用编辑栏 */
import MediaImageEditPanel from '@/components/canvas/edit/MediaImageEditPanel.vue'
import type { CanvasFlowNode } from '@/types/canvas'

defineProps<{ node: CanvasFlowNode }>()
</script>

<template>
  <MediaImageEditPanel :node="node" />
</template>
