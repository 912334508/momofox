<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import { getQuickAddItems } from '@/canvas/registry'
import type { CanvasNodeKind } from '@/types/canvas'

const emit = defineEmits<{
  add: [kind: CanvasNodeKind]
}>()

const { t } = useI18n()
const items = getQuickAddItems()
</script>

<template>
  <div class="ff-quick-add" role="group" :aria-label="t('canvas.quickAddHint')">
    <div class="ff-quick-grid">
      <button
        v-for="item in items"
        :key="item.kind"
        type="button"
        class="ff-quick-chip"
        @click="emit('add', item.kind)"
      >
        <span v-if="item.quickAdd.badge" class="ff-badge">
          {{ t(`canvas.badge.${item.quickAdd.badge}`) }}
        </span>
        <span class="ff-quick-icon" aria-hidden="true">
          <NavIcon :name="item.quickAdd.icon" />
        </span>
        <span class="ff-quick-label">{{ t(`canvas.kind.${item.kind}`) }}</span>
      </button>
    </div>
    <p class="ff-quick-hint">
      <NavIcon name="mousePointer" />
      <span>{{ t('canvas.quickAddHint') }}</span>
    </p>
  </div>
</template>

<style scoped>
.ff-quick-add {
  position: absolute;
  left: 0;
  right: 0;
  top: 42%;
  transform: translateY(-50%);
  z-index: 12;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 22px;
  pointer-events: none;
  width: 100%;
  /* 左右边距对称，中间 6 列均分全宽 */
  padding: 0 96px;
  box-sizing: border-box;
}
.ff-quick-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
  pointer-events: auto;
}
.ff-quick-chip {
  position: relative;
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  min-width: 0;
  height: 64px;
  padding: 0 16px;
  border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--text) 16%, transparent);
  background: color-mix(in srgb, var(--sidebar-bg) 38%, transparent);
  -webkit-backdrop-filter: blur(20px) saturate(1.4);
  backdrop-filter: blur(20px) saturate(1.4);
  box-shadow:
    0 10px 28px color-mix(in srgb, var(--shadow) 55%, transparent),
    0 2px 8px color-mix(in srgb, var(--shadow) 35%, transparent);
  color: var(--text);
  cursor: pointer;
  transition:
    background 0.18s ease,
    border-color 0.18s ease,
    box-shadow 0.18s ease,
    transform 0.18s ease;
}
.ff-quick-chip:hover {
  transform: translateY(-2px);
  background: color-mix(in srgb, var(--sidebar-bg) 55%, transparent);
  border-color: color-mix(in srgb, var(--text) 18%, transparent);
  box-shadow:
    0 16px 36px color-mix(in srgb, var(--shadow) 75%, transparent),
    0 6px 14px color-mix(in srgb, var(--shadow) 45%, transparent);
}
.ff-quick-chip:active {
  transform: translateY(0);
  box-shadow:
    0 6px 16px color-mix(in srgb, var(--shadow) 50%, transparent);
}

/* 暗色主题：加强描边，避免按钮融进背景 */
:global(:root[data-theme='dark']) .ff-quick-chip {
  border-color: rgba(255, 255, 255, 0.32);
  background: color-mix(in srgb, var(--sidebar-bg) 52%, transparent);
  box-shadow:
    0 10px 28px rgba(0, 0, 0, 0.35),
    0 2px 8px rgba(0, 0, 0, 0.2);
}
:global(:root[data-theme='dark']) .ff-quick-chip:hover {
  border-color: rgba(255, 255, 255, 0.42);
  background: color-mix(in srgb, var(--sidebar-bg) 68%, transparent);
}
.ff-quick-icon {
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  color: var(--text2);
  flex-shrink: 0;
}
.ff-quick-icon :deep(.icon) {
  width: 24px;
  height: 24px;
}
.ff-quick-label {
  font-size: 16px;
  font-weight: 550;
  letter-spacing: 0.01em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ff-badge {
  position: absolute;
  top: -7px;
  right: 8px;
  font-size: 11px;
  font-weight: 650;
  line-height: 1;
  padding: 4px 7px;
  border-radius: 999px;
  color: #fff;
  background: #7c5cfc;
  box-shadow: 0 2px 6px rgba(124, 92, 252, 0.35);
}
.ff-quick-hint {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text3);
  font-size: 14px;
  pointer-events: none;
}
.ff-quick-hint :deep(.icon) {
  width: 15px;
  height: 15px;
  opacity: 0.85;
}

@media (max-width: 1100px) {
  .ff-quick-add {
    padding: 0 72px;
  }
  .ff-quick-chip {
    height: 56px;
  }
  .ff-quick-label {
    font-size: 15px;
  }
}

@media (max-width: 900px) {
  .ff-quick-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .ff-quick-add {
    padding: 0 48px;
  }
}

@media (max-width: 560px) {
  .ff-quick-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .ff-quick-add {
    padding: 0 20px;
  }
  .ff-quick-chip {
    height: 52px;
    gap: 8px;
  }
  .ff-quick-label {
    font-size: 14px;
  }
}
</style>
