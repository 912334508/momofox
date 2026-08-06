<script setup lang="ts">
/** 图片节点 · 抠图确认弹窗（限免） */
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'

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
      class="ff-cutout-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="ff-cutout-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.cutout.title')"
        @click.stop
      >
        <header class="ff-cutout-head">
          <div>
            <h3>{{ t('canvas.cutout.title') }}</h3>
            <p>{{ t('canvas.cutout.subtitle') }}</p>
          </div>
          <span class="ff-action-credit" :title="t('canvas.cutout.freeHint')">
            <i class="ff-action-credit-gem" aria-hidden="true" />
            {{ t('canvas.cutout.free') }}
          </span>
        </header>

        <footer class="ff-cutout-foot">
          <button type="button" class="ff-cutout-cancel" @click="emit('close')">
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="ff-cutout-start"
            :title="t('canvas.cutout.start')"
            @click="emit('generate')"
          >
            <NavIcon name="sendUp" />
            <span>{{ t('canvas.cutout.start') }}</span>
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-cutout-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 18, 26, 0.42);
  backdrop-filter: blur(6px);
}
.ff-cutout-dialog {
  width: min(380px, calc(100vw - 32px));
  padding: 22px 20px 16px;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 22%, #e4e4e7);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 22px 56px rgba(15, 23, 42, 0.2);
}
:root[data-theme='dark'] .ff-cutout-dialog {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 36%, #4b5568);
  background: rgba(30, 35, 48, 0.98);
  box-shadow: 0 22px 56px rgba(0, 0, 0, 0.45);
}
.ff-cutout-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 28px;
}
.ff-cutout-head h3 {
  margin: 0;
  color: #18181b;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}
.ff-cutout-head p {
  margin: 8px 0 0;
  color: #71717a;
  font-size: 13px;
  line-height: 1.5;
}
:root[data-theme='dark'] .ff-cutout-head h3 {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-cutout-head p {
  color: #a1a1aa;
}
.ff-cutout-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}
.ff-cutout-cancel {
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
.ff-cutout-cancel:hover {
  background: #f4f4f5;
  color: #3f3f46;
}
:root[data-theme='dark'] .ff-cutout-cancel {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-cutout-cancel:hover {
  background: #2a3140;
  color: #e4e4e7;
}
.ff-cutout-start {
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
.ff-cutout-start:hover {
  filter: brightness(1.06);
  transform: translateY(-1px);
}
.ff-cutout-start :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
  color: #fff;
}
.ff-cutout-start :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #fff;
  stroke-width: 2.1;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
