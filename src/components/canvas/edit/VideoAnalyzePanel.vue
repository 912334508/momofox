<script setup lang="ts">
/**
 * 视频节点 · 解析确认弹窗
 * 确认后生成文本节点（创作文案）
 */
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'

/** Mock 积分消耗（展示用） */
const VIDEO_ANALYZE_CREDIT_COST = 5

defineProps<{
  open: boolean
  submitting?: boolean
}>()

const emit = defineEmits<{
  close: []
  submit: []
}>()

const { t } = useI18n()
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-video-analyze-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="ff-video-analyze-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.videoAnalyze.title')"
        @click.stop
      >
        <header class="ff-video-analyze-head">
          <div>
            <h3>{{ t('canvas.videoAnalyze.title') }}</h3>
            <p>{{ t('canvas.videoAnalyze.subtitle') }}</p>
          </div>
          <span class="ff-action-credit" :title="t('canvas.videoConsole.creditHint')">
            <i class="ff-action-credit-gem" aria-hidden="true" />
            {{ VIDEO_ANALYZE_CREDIT_COST }}
          </span>
        </header>

        <footer class="ff-video-analyze-foot">
          <button type="button" class="ff-video-analyze-cancel" @click="emit('close')">
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="ff-video-analyze-submit"
            :disabled="submitting"
            :title="t('canvas.videoAnalyze.submit')"
            @click="emit('submit')"
          >
            <NavIcon name="sendUp" />
            <span>{{ t('canvas.videoAnalyze.submit') }}</span>
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-video-analyze-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 18, 26, 0.42);
  backdrop-filter: blur(6px);
}
.ff-video-analyze-dialog {
  width: min(380px, calc(100vw - 32px));
  padding: 22px 20px 16px;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 22%, #e4e4e7);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 22px 56px rgba(15, 23, 42, 0.2);
}
:root[data-theme='dark'] .ff-video-analyze-dialog {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 36%, #4b5568);
  background: rgba(30, 35, 48, 0.98);
  box-shadow: 0 22px 56px rgba(0, 0, 0, 0.45);
}
.ff-video-analyze-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 28px;
}
.ff-video-analyze-head h3 {
  margin: 0;
  color: #18181b;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}
.ff-video-analyze-head p {
  margin: 8px 0 0;
  color: #71717a;
  font-size: 13px;
  line-height: 1.5;
}
:root[data-theme='dark'] .ff-video-analyze-head h3 {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-video-analyze-head p {
  color: #a1a1aa;
}
.ff-video-analyze-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}
.ff-video-analyze-cancel {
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
.ff-video-analyze-cancel:hover {
  background: #f4f4f5;
  color: #3f3f46;
}
:root[data-theme='dark'] .ff-video-analyze-cancel {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-video-analyze-cancel:hover {
  background: #2a3140;
  color: #e4e4e7;
}
.ff-video-analyze-submit {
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
  transition:
    transform 0.15s ease,
    filter 0.15s ease,
    opacity 0.15s ease;
}
.ff-video-analyze-submit:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}
.ff-video-analyze-submit:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  transform: none;
}
.ff-video-analyze-submit :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
  color: #fff;
}
.ff-video-analyze-submit :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #fff;
  stroke-width: 2.1;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
