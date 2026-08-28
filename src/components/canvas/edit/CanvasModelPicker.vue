<script setup lang="ts">
/**
 * 通用模型选择弹层（角色/文本等共用）
 * 支持列表描述、VIP 标识；部分模型右侧显示「深度思考」开关
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import type { CanvasModelOption } from '@/types/canvas'

const props = withDefaults(
  defineProps<{
    model: string
    models: CanvasModelOption[]
    deepThinking?: boolean
    /** i18n 描述：默认 canvas.models.descs.{descKey} */
    descI18nPrefix?: string
  }>(),
  {
    deepThinking: false,
    descI18nPrefix: 'canvas.models.descs',
  },
)

const emit = defineEmits<{
  'update:model': [v: string]
  'update:deepThinking': [v: boolean]
}>()

const { t, te } = useI18n()
const open = ref(false)
const rootEl = ref<HTMLElement | null>(null)

const modelDisplay = computed(() => {
  const hit = props.models.find((m) => m.id === props.model)
  return hit?.label || props.model || t('canvas.models.select')
})

const currentSupportsThinking = computed(() => {
  const hit = props.models.find((m) => m.id === props.model)
  return !!hit?.supportsThinking
})

function modelDesc(m: CanvasModelOption) {
  const key = m.descKey || 'default'
  const full = `${props.descI18nPrefix}.${key}`
  if (te(full)) return t(full)
  if (te(`canvas.characterConsole.modelDescs.${key}`)) {
    return t(`canvas.characterConsole.modelDescs.${key}`)
  }
  return t('canvas.models.descs.default')
}

function pickModel(m: CanvasModelOption) {
  emit('update:model', m.id)
  if (!m.supportsThinking) {
    emit('update:deepThinking', false)
  }
  open.value = false
}

function onThinkingToggle(m: CanvasModelOption, checked: boolean, ev: Event) {
  ev.stopPropagation()
  if (!m.supportsThinking) return
  if (props.model !== m.id) {
    emit('update:model', m.id)
  }
  emit('update:deepThinking', checked)
}

function thinkingOn(m: CanvasModelOption) {
  return props.model === m.id && props.deepThinking && !!m.supportsThinking
}

function onDocPointer(ev: PointerEvent) {
  if (!open.value || !rootEl.value) return
  if (rootEl.value.contains(ev.target as Node)) return
  open.value = false
}

onMounted(() => document.addEventListener('pointerdown', onDocPointer, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocPointer, true))
</script>

<template>
  <div ref="rootEl" class="ff-model-picker">
    <button
      type="button"
      class="ff-model-pill"
      :class="{ open }"
      @click="open = !open"
    >
      <NavIcon name="sliders" />
      <span class="ff-model-pill-text">{{ modelDisplay }}</span>
      <span
        v-if="currentSupportsThinking && deepThinking"
        class="ff-model-pill-think"
        :title="t('canvas.models.thinkingOn')"
      >
        {{ t('canvas.models.thinkingShort') }}
      </span>
      <NavIcon name="chevronDown" />
    </button>

    <div v-if="open" class="ff-model-panel" @click.stop @mousedown.stop>
      <div class="ff-model-title">{{ t('canvas.models.select') }}</div>
      <div
        v-for="m in models"
        :key="m.id"
        role="button"
        tabindex="0"
        class="ff-model-item"
        :class="{ active: model === m.id }"
        @click="pickModel(m)"
        @keydown.enter.prevent="pickModel(m)"
        @keydown.space.prevent="pickModel(m)"
      >
        <span class="ff-model-ico">
          <NavIcon name="sliders" />
        </span>
        <span class="ff-model-body">
          <span class="ff-model-name">
            <span class="ff-model-label">{{ m.label }}</span>
            <i v-if="m.vip" class="ff-model-vip" aria-hidden="true" />
          </span>
          <small>{{ modelDesc(m) }}</small>
        </span>

        <label
          v-if="m.supportsThinking"
          class="ff-model-think"
          :title="t('canvas.models.thinking')"
          @click.stop
          @mousedown.stop
        >
          <span class="ff-model-think-label">{{ t('canvas.models.thinkingShort') }}</span>
          <input
            type="checkbox"
            class="ff-model-think-input"
            :checked="thinkingOn(m)"
            @change="onThinkingToggle(m, ($event.target as HTMLInputElement).checked, $event)"
            @click.stop
          />
          <span class="ff-model-think-ui" aria-hidden="true" />
        </label>
        <span v-else-if="model === m.id" class="ff-model-check" aria-hidden="true">
          <NavIcon name="check" />
        </span>
        <span v-else class="ff-model-spacer" aria-hidden="true" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.ff-model-picker {
  position: relative;
  flex: 0 1 auto;
  min-width: 0;
}
.ff-model-pill {
  position: relative;
  height: 34px;
  max-width: 200px;
  padding: 0 8px;
  border: 0;
  border-radius: 10px;
  color: #27272a;
  background: transparent;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font: inherit;
  cursor: pointer;
}
.ff-model-pill:hover,
.ff-model-pill.open {
  background: #f4f4f5;
}
.ff-model-pill-text {
  max-width: 110px;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ff-model-pill-think {
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 650;
  line-height: 1;
  padding: 3px 6px;
  border-radius: 999px;
  color: var(--primary);
  background: color-mix(in srgb, var(--primary) 16%, transparent);
}
.ff-model-pill :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
  flex-shrink: 0;
}
.ff-model-pill :deep(.icon:last-child) {
  width: 12px;
  height: 12px;
  opacity: 0.55;
}
.ff-model-pill :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}

.ff-model-panel {
  position: absolute;
  left: 0;
  bottom: calc(100% + 10px);
  z-index: 40;
  width: min(340px, calc(100vw - 24px));
  min-width: 300px;
  padding: 10px;
  box-sizing: border-box;
  border-radius: 18px;
  background: color-mix(in srgb, var(--sidebar-bg, #1e2330) 94%, var(--bg, #0b0d12));
  border: 1px solid var(--border, #3f4654);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(16px);
  color: var(--text, #f4f4f5);
}
:root:not([data-theme='dark']) .ff-model-panel {
  background: #fff;
  border-color: #e4e4e7;
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.14);
  color: #18181b;
}
.ff-model-title {
  padding: 4px 8px 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text2, #a1a1aa);
}
.ff-model-item {
  width: 100%;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border: 1px solid transparent;
  border-radius: 14px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font: inherit;
  min-height: 56px;
}
.ff-model-item:hover {
  background: color-mix(in srgb, var(--card, #2a3140) 80%, transparent);
}
:root:not([data-theme='dark']) .ff-model-item:hover {
  background: #f4f4f5;
}
.ff-model-item.active {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 12%, transparent);
}
.ff-model-ico {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--card, #2a3140) 90%, transparent);
  display: grid;
  place-items: center;
  flex: 0 0 36px;
}
:root:not([data-theme='dark']) .ff-model-ico {
  background: #f4f4f5;
}
.ff-model-ico :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-model-ico :deep(svg) {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
.ff-model-body {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  overflow: hidden;
}
.ff-model-name {
  font-size: 13px;
  font-weight: 650;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
}
.ff-model-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ff-model-body small {
  font-size: 11px;
  line-height: 1.35;
  color: var(--text2, #a1a1aa);
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ff-model-vip {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: var(--primary);
  transform: rotate(45deg);
  display: inline-block;
  flex-shrink: 0;
}
.ff-model-check {
  flex: 0 0 16px;
  width: 16px;
  height: 16px;
  color: var(--primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.ff-model-check :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-model-check :deep(svg) {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ff-model-spacer {
  flex: 0 0 52px;
  width: 52px;
  height: 1px;
}
.ff-model-think {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  user-select: none;
}
.ff-model-think-label {
  font-size: 11px;
  color: var(--text2, #a1a1aa);
  white-space: nowrap;
}
.ff-model-think-input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
  pointer-events: none;
}
.ff-model-think-ui {
  position: relative;
  width: 34px;
  height: 20px;
  border-radius: 999px;
  background: #3f4654;
  transition: background 0.15s ease;
  flex-shrink: 0;
}
:root:not([data-theme='dark']) .ff-model-think-ui {
  background: #d4d4d8;
}
.ff-model-think-ui::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  transition: transform 0.15s ease;
}
.ff-model-think-input:checked + .ff-model-think-ui {
  background: var(--primary);
}
.ff-model-think-input:checked + .ff-model-think-ui::after {
  transform: translateX(14px);
}
.ff-model-think-input:focus-visible + .ff-model-think-ui {
  outline: 2px solid #a78bfa;
  outline-offset: 2px;
}

:root[data-theme='dark'] .ff-model-pill {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-model-pill:hover,
:root[data-theme='dark'] .ff-model-pill.open {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-model-pill-think {
  color: #c4b5fd;
  background: color-mix(in srgb, var(--primary) 22%, transparent);
}
</style>
