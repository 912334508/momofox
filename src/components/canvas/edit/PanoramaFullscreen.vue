<script setup lang="ts">
/** 全景全屏查看：拖拽看角度 / 滚轮缩放 */
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import PanoramaViewer from '@/components/canvas/edit/PanoramaViewer.vue'

defineProps<{
  open: boolean
  imageUrl: string
  title?: string
}>()

const emit = defineEmits<{
  close: []
}>()

const { t } = useI18n()
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-pano-fs-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <button type="button" class="ff-pano-fs-close" :title="t('common.close')" @click="emit('close')">
        <NavIcon name="close" />
      </button>
      <div class="ff-pano-fs-stage" @click.stop>
        <PanoramaViewer :image-url="imageUrl" />
        <div class="ff-pano-fs-meta">
          <strong>{{ title || t('canvas.panoramaViewer.title') }}</strong>
          <span>{{ t('canvas.panoramaViewer.hint') }}</span>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-pano-fs-mask {
  position: fixed;
  inset: 0;
  z-index: 1360;
  display: grid;
  place-items: center;
  padding: 28px;
  background: rgba(9, 10, 15, 0.82);
}
.ff-pano-fs-stage {
  position: relative;
  width: min(1100px, calc(100vw - 48px));
  height: min(72vh, 720px);
  border-radius: 18px;
  overflow: hidden;
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.45);
}
.ff-pano-fs-meta {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 14px;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 14px;
  padding: 10px 14px;
  border-radius: 12px;
  background: rgba(15, 18, 26, 0.62);
  color: #f4f4f5;
  backdrop-filter: blur(10px);
  pointer-events: none;
}
.ff-pano-fs-meta strong {
  font-size: 14px;
  font-weight: 700;
}
.ff-pano-fs-meta span {
  font-size: 12px;
  opacity: 0.85;
}
.ff-pano-fs-close {
  position: absolute;
  top: 20px;
  right: 20px;
  z-index: 3;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 12px;
  background: #fff;
  color: #18181b;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-pano-fs-close :deep(.icon) {
  width: 18px;
  height: 18px;
  display: inline-flex;
}
.ff-pano-fs-close :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}
@media (max-width: 640px) {
  .ff-pano-fs-mask {
    padding: 12px;
  }
  .ff-pano-fs-stage {
    width: calc(100vw - 24px);
    height: min(68vh, 560px);
  }
}
</style>
