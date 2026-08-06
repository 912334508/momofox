<script setup lang="ts">
/** 图片节点 · 超分确认弹窗 */
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'

const UPSCALE_CREDIT_COST = 1

defineProps<{
  open: boolean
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
      class="ff-upscale-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="ff-upscale-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.upscale.title')"
        @click.stop
      >
        <header class="ff-upscale-head">
          <div>
            <h3>{{ t('canvas.upscale.title') }}</h3>
            <p>{{ t('canvas.upscale.subtitle') }}</p>
          </div>
          <span class="ff-action-credit" :title="t('canvas.imageConsole.creditHint')">
            <i class="ff-action-credit-gem" aria-hidden="true" />
            {{ UPSCALE_CREDIT_COST }}
          </span>
        </header>

        <footer class="ff-upscale-foot">
          <button type="button" class="ff-upscale-cancel" @click="emit('close')">
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="ff-upscale-start"
            :title="t('canvas.upscale.start')"
            @click="emit('generate')"
          >
            <NavIcon name="sendUp" />
            <span>{{ t('canvas.upscale.start') }}</span>
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-upscale-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 18, 26, 0.42);
  backdrop-filter: blur(6px);
}
.ff-upscale-dialog {
  width: min(380px, calc(100vw - 32px));
  padding: 22px 20px 16px;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 22%, #e4e4e7);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 22px 56px rgba(15, 23, 42, 0.2);
}
:root[data-theme='dark'] .ff-upscale-dialog {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 36%, #4b5568);
  background: rgba(30, 35, 48, 0.98);
  box-shadow: 0 22px 56px rgba(0, 0, 0, 0.45);
}
.ff-upscale-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 28px;
}
.ff-upscale-head h3 {
  margin: 0;
  color: #18181b;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}
.ff-upscale-head p {
  margin: 8px 0 0;
  color: #71717a;
  font-size: 13px;
  line-height: 1.5;
}
:root[data-theme='dark'] .ff-upscale-head h3 {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-upscale-head p {
  color: #a1a1aa;
}
.ff-upscale-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}
.ff-upscale-cancel {
  height: 40px;
  padding: 0 14px;
  border: none;
  border-radius: 12px;
  background: transparent;
  color: #71717a;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.ff-upscale-cancel:hover {
  background: #f4f4f5;
  color: #3f3f46;
}
:root[data-theme='dark'] .ff-upscale-cancel {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-upscale-cancel:hover {
  background: #2a3140;
  color: #e4e4e7;
}
.ff-upscale-start {
  height: 40px;
  padding: 0 16px;
  border: none;
  border-radius: 999px;
  background: var(--ff-action-bg);
  color: #fff;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 8px 20px var(--ff-action-shadow);
  transition: transform 0.15s ease, filter 0.15s ease;
}
.ff-upscale-start:hover {
  filter: brightness(1.06);
  transform: translateY(-1px);
}
.ff-upscale-start :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
  color: #fff;
}
.ff-upscale-start :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #fff;
  stroke-width: 2.1;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
