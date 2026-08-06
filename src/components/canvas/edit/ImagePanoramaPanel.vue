<script setup lang="ts">
/** 图片 / 场景共用 · 720° 全景确认弹窗 */
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'

const PANORAMA_CREDIT_COST = 19

defineProps<{
  open: boolean
  imageUrl: string
}>()

const emit = defineEmits<{
  close: []
  generate: []
}>()

const { t } = useI18n()
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-panorama-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="ff-panorama-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.imageConsole.panoramaDialog.title')"
        @click.stop
      >
        <header class="ff-panorama-header">
          <div>
            <span class="ff-panorama-kicker">{{ t('canvas.imageConsole.tools.panorama') }}</span>
            <h3>{{ t('canvas.imageConsole.panoramaDialog.title') }}</h3>
          </div>
          <button
            type="button"
            class="ff-panorama-close"
            :title="t('common.close')"
            @click="emit('close')"
          >
            <NavIcon name="close" />
          </button>
        </header>

        <div class="ff-panorama-preview">
          <img :src="imageUrl" alt="" />
          <span>{{ t('canvas.imageConsole.panoramaDialog.currentImage') }}</span>
        </div>

        <div class="ff-panorama-composer">
          <button type="button" class="ff-panorama-reference">
            <img :src="imageUrl" alt="" />
            <span>{{ t('canvas.imageConsole.panoramaDialog.referenceImage') }}</span>
          </button>
          <p>{{ t('canvas.imageConsole.panoramaDialog.confirmPrompt') }}</p>
          <span class="ff-action-credit" :title="t('canvas.imageConsole.creditHint')">
            <i class="ff-action-credit-gem" aria-hidden="true" />
            {{ PANORAMA_CREDIT_COST }}
          </span>
          <button
            type="button"
            class="ff-action-send"
            :title="t('canvas.imageConsole.panoramaDialog.generate')"
            @click="emit('generate')"
          >
            <NavIcon name="sendUp" />
          </button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-panorama-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 18, 26, 0.46);
  backdrop-filter: blur(8px);
}
.ff-panorama-dialog {
  width: min(720px, calc(100vw - 32px));
  padding: 22px;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid, #6366f1) 20%, #e4e4e7);
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.97);
  box-shadow: 0 28px 80px rgba(15, 23, 42, 0.24);
}
:root[data-theme='dark'] .ff-panorama-dialog {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 34%, #4b5568);
  background: rgba(30, 35, 48, 0.98);
}
.ff-panorama-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.ff-panorama-kicker {
  color: var(--nav-active-solid, #6366f1);
  font-size: 12px;
  font-weight: 700;
}
.ff-panorama-header h3 {
  margin: 4px 0 0;
  color: #18181b;
  font-size: 18px;
  line-height: 1.4;
}
:root[data-theme='dark'] .ff-panorama-header h3 {
  color: #f4f4f5;
}
.ff-panorama-close {
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 10px;
  background: #f4f4f5;
  color: #52525b;
  display: grid;
  place-items: center;
  cursor: pointer;
}
:root[data-theme='dark'] .ff-panorama-close {
  background: #2a3140;
  color: #e4e4e7;
}
.ff-panorama-close :deep(.icon) {
  width: 17px;
  height: 17px;
  display: inline-flex;
}
.ff-panorama-close :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}
.ff-panorama-preview {
  position: relative;
  height: 260px;
  margin-bottom: 16px;
  border-radius: 18px;
  overflow: hidden;
  background: #f4f4f5;
}
.ff-panorama-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-panorama-preview span {
  position: absolute;
  left: 12px;
  bottom: 12px;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.68);
  color: #fff;
  font-size: 11px;
  backdrop-filter: blur(8px);
}
.ff-panorama-composer {
  min-height: 72px;
  padding: 8px 10px 8px 8px;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid, #6366f1) 24%, #e4e4e7);
  border-radius: 22px;
  display: flex;
  align-items: center;
  gap: 12px;
  background: #fff;
  box-shadow: 0 8px 28px color-mix(in srgb, var(--nav-active-solid, #6366f1) 10%, transparent);
}
:root[data-theme='dark'] .ff-panorama-composer {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 38%, #4b5568);
  background: #252b38;
}
.ff-panorama-reference {
  flex: 0 0 auto;
  height: 54px;
  padding: 5px 10px 5px 5px;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid, #6366f1) 34%, #e4e4e7);
  border-radius: 15px;
  background: color-mix(in srgb, var(--nav-active-solid, #6366f1) 8%, #fff);
  color: var(--nav-active-solid, #6366f1);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
}
.ff-panorama-reference img {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  object-fit: cover;
}
.ff-panorama-composer p {
  flex: 1;
  min-width: 0;
  margin: 0;
  color: #27272a;
  font-size: 14px;
  line-height: 1.5;
}
:root[data-theme='dark'] .ff-panorama-composer p {
  color: #f4f4f5;
}
@media (max-width: 640px) {
  .ff-panorama-mask {
    padding: 12px;
  }
  .ff-panorama-dialog {
    width: calc(100vw - 24px);
    padding: 16px;
    border-radius: 20px;
  }
  .ff-panorama-preview {
    height: 210px;
  }
  .ff-panorama-composer {
    flex-wrap: wrap;
  }
  .ff-panorama-composer p {
    flex-basis: calc(100% - 80px);
  }
}
</style>
