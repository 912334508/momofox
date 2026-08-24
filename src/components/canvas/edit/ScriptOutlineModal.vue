<script setup lang="ts">
/**
 * 画布剧本大纲弹窗 — 尺寸对齐文本节点全屏（min 920×820）
 */
import { onBeforeUnmount, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import ScriptAnalysisView from '@/components/workspace/stages/ScriptAnalysisView.vue'
import type { NovelAnalysisResult } from '@/types'

const props = defineProps<{
  open: boolean
  analysis: NovelAnalysisResult | null
}>()

const emit = defineEmits<{
  close: []
  change: [value: NovelAnalysisResult]
}>()

const { t } = useI18n()

function onKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape' && props.open) {
    ev.preventDefault()
    emit('close')
  }
}

watch(
  () => props.open,
  (on) => {
    if (on) window.addEventListener('keydown', onKeydown)
    else window.removeEventListener('keydown', onKeydown)
  },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open && analysis"
      class="ff-text-fs-mask ff-script-outline-mask"
      role="presentation"
      @click.self="emit('close')"
    >
      <div
        class="ff-text-fs-panel ff-script-outline-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.scriptConsole.outlineTitle')"
        @click.stop
      >
        <button
          type="button"
          class="ff-script-outline-close"
          :title="t('common.close')"
          :aria-label="t('common.close')"
          @click="emit('close')"
        >
          <NavIcon name="close" />
        </button>
        <div class="ff-script-outline-body">
          <ScriptAnalysisView
            :analysis="analysis"
            hide-dock
            @change="emit('change', $event)"
            @next="emit('close')"
          />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style>
/* 与文本节点全屏同尺寸；挂 body，用全局选择器 */
.ff-script-outline-panel {
  position: relative;
  width: min(920px, 100%);
  height: min(820px, 92vh);
  padding: 16px 18px 14px;
  box-sizing: border-box;
  background: #f4f5f9;
  border-color: #e2e5ec;
  color: #1f2937;
}

:root[data-theme='dark'] .ff-script-outline-panel {
  background: #12141c;
  border-color: rgba(255, 255, 255, 0.1);
  color: var(--text);
}

:root[data-theme='light'] .ff-script-outline-panel {
  background: #f4f5f9;
}

.ff-script-outline-close {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 2;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid #d8dbe3;
  border-radius: 50%;
  background: #fff;
  color: #4b5563;
  display: grid;
  place-items: center;
  cursor: pointer;
}

:root[data-theme='dark'] .ff-script-outline-close {
  border-color: rgba(255, 255, 255, 0.12);
  background: color-mix(in srgb, var(--text) 6%, transparent);
  color: var(--text);
}

.ff-script-outline-close:hover {
  color: #fff;
  border-color: transparent;
  background: var(--nav-item-active, linear-gradient(90deg, #ec4899, #8b5cf6));
  box-shadow: 0 4px 14px var(--nav-item-shadow, rgba(139, 92, 246, 0.35));
}

.ff-script-outline-close .icon {
  width: 16px;
  height: 16px;
  display: flex;
}

.ff-script-outline-close .icon svg {
  width: 16px;
  height: 16px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.ff-script-outline-body {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding-right: 28px;
  overflow: hidden;
}

.ff-script-outline-body .sa-page {
  height: 100%;
  min-height: 0;
}

.ff-script-outline-body .sa-card {
  flex: 1;
  min-height: 0;
}

.ff-script-outline-body .sa-head {
  padding-right: 28px;
}

.ff-script-outline-body .sa-head h2 {
  font-size: 0.95rem;
  font-weight: 600;
}
</style>
