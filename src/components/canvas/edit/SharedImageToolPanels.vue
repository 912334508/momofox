<script setup lang="ts">
/** 图片 / 角色 / 场景共用的媒体编辑弹窗集合 */
import ImagePanoramaPanel from '@/components/canvas/edit/ImagePanoramaPanel.vue'
import ImageUpscalePanel from '@/components/canvas/edit/ImageUpscalePanel.vue'
import ImageCropPanel from '@/components/canvas/edit/ImageCropPanel.vue'
import ImageRotatePanel from '@/components/canvas/edit/ImageRotatePanel.vue'
import ImageAnalyzePanel from '@/components/canvas/edit/ImageAnalyzePanel.vue'
import ImageCutoutPanel from '@/components/canvas/edit/ImageCutoutPanel.vue'
import ImageOutpaintPanel from '@/components/canvas/edit/ImageOutpaintPanel.vue'
import type { ImageCropPayload } from '@/canvas/crop'
import type { ImageRotatePayload } from '@/canvas/rotate'
import type { ImageOutpaintPayload } from '@/canvas/outpaint'

defineProps<{
  nodeId: string
  imageUrl: string
  panoramaOpen: boolean
  upscaleOpen: boolean
  cropOpen: boolean
  rotateOpen: boolean
  analyzeOpen: boolean
  cutoutOpen: boolean
  outpaintOpen: boolean
}>()

const emit = defineEmits<{
  'update:panoramaOpen': [value: boolean]
  'update:upscaleOpen': [value: boolean]
  'update:cropOpen': [value: boolean]
  'update:rotateOpen': [value: boolean]
  'update:analyzeOpen': [value: boolean]
  'update:cutoutOpen': [value: boolean]
  'update:outpaintOpen': [value: boolean]
  panoramaGenerate: []
  upscaleGenerate: []
  cropApply: [payload: ImageCropPayload]
  rotateApply: [payload: ImageRotatePayload]
  analyzeGenerate: []
  cutoutGenerate: []
  outpaintGenerate: [payload: ImageOutpaintPayload]
}>()
</script>

<template>
  <ImagePanoramaPanel
    :open="panoramaOpen"
    :image-url="imageUrl"
    @close="emit('update:panoramaOpen', false)"
    @generate="emit('panoramaGenerate')"
  />
  <ImageUpscalePanel
    :open="upscaleOpen"
    @close="emit('update:upscaleOpen', false)"
    @generate="emit('upscaleGenerate')"
  />
  <ImageCropPanel
    :open="cropOpen"
    :node-id="nodeId"
    :image-url="imageUrl"
    @close="emit('update:cropOpen', false)"
    @apply="emit('cropApply', $event)"
  />
  <ImageRotatePanel
    :open="rotateOpen"
    :node-id="nodeId"
    :image-url="imageUrl"
    @close="emit('update:rotateOpen', false)"
    @apply="emit('rotateApply', $event)"
  />
  <ImageAnalyzePanel
    :open="analyzeOpen"
    @close="emit('update:analyzeOpen', false)"
    @generate="emit('analyzeGenerate')"
  />
  <ImageCutoutPanel
    :open="cutoutOpen"
    @close="emit('update:cutoutOpen', false)"
    @generate="emit('cutoutGenerate')"
  />
  <ImageOutpaintPanel
    :open="outpaintOpen"
    :node-id="nodeId"
    :image-url="imageUrl"
    @close="emit('update:outpaintOpen', false)"
    @generate="emit('outpaintGenerate', $event)"
  />
</template>
