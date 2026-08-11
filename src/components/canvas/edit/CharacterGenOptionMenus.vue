<script setup lang="ts">
/** 兼容入口 → MediaGenOptionMenus */
import MediaGenOptionMenus from '@/components/canvas/edit/MediaGenOptionMenus.vue'
import type { CanvasModelOption } from '@/types/canvas'

defineProps<{
  styleLabel: string
  model: string
  ratio: string
  resolution: string
  models: CanvasModelOption[]
}>()

const emit = defineEmits<{
  'update:styleLabel': [v: string]
  'update:model': [v: string]
  'update:ratio': [v: string]
  'update:resolution': [v: string]
}>()
</script>

<template>
  <MediaGenOptionMenus
    :style-label="styleLabel"
    :model="model"
    :ratio="ratio"
    :resolution="resolution"
    :models="models"
    @update:style-label="emit('update:styleLabel', $event)"
    @update:model="emit('update:model', $event)"
    @update:ratio="emit('update:ratio', $event)"
    @update:resolution="emit('update:resolution', $event)"
  />
</template>
