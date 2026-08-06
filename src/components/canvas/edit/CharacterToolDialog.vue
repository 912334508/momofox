<script setup lang="ts">
/**
 * 角色节点 · 通用生成弹窗（三视图 / 特写 / 表情九宫格等）
 * 上下布局：上原图，下横向栏（左模型下拉，右积分+发送）
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import { getNodeDefinition } from '@/canvas/registry'
import { defaultModelFor } from '@/types/canvas'

const CREDIT_COST = 1

const props = defineProps<{
  open: boolean
  imageUrl: string
  title: string
  generateLabel: string
  initialModel?: string
}>()

const emit = defineEmits<{
  close: []
  generate: [payload: { model: string }]
}>()

const { t } = useI18n()
const models = computed(() => getNodeDefinition('character')?.models ?? [])
const selectedModel = ref(props.initialModel || defaultModelFor('character'))
const modelMenuOpen = ref(false)
const modelRoot = ref<HTMLElement | null>(null)

const selectedLabel = computed(
  () => models.value.find((m) => m.id === selectedModel.value)?.label || selectedModel.value,
)

watch(
  () => props.open,
  (open) => {
    if (!open) {
      modelMenuOpen.value = false
      return
    }
    const fallback = defaultModelFor('character')
    const preferred = props.initialModel || fallback
    selectedModel.value = models.value.some((m) => m.id === preferred)
      ? preferred
      : fallback
    modelMenuOpen.value = false
  },
)

function pickModel(id: string) {
  selectedModel.value = id
  modelMenuOpen.value = false
}

function onGenerate() {
  if (!props.imageUrl || !selectedModel.value) return
  emit('generate', { model: selectedModel.value })
}

function onDocPointerDown(ev: PointerEvent) {
  if (!modelMenuOpen.value || !modelRoot.value) return
  if (!modelRoot.value.contains(ev.target as Node)) modelMenuOpen.value = false
}

function onKeydown(ev: KeyboardEvent) {
  if (!props.open) return
  if (ev.key === 'Escape') {
    if (modelMenuOpen.value) {
      modelMenuOpen.value = false
      return
    }
    emit('close')
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-char-tool-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="ff-char-tool-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        @click.stop
      >
        <header class="ff-char-tool-head">
          <h2>{{ title }}</h2>
          <button type="button" :title="t('common.close')" @click="emit('close')">
            <NavIcon name="close" />
          </button>
        </header>

        <div class="ff-char-tool-preview">
          <img v-if="imageUrl" :src="imageUrl" alt="" />
          <div v-else class="ff-char-tool-empty">{{ t('canvas.characterTools.noImage') }}</div>
        </div>

        <div class="ff-char-tool-foot">
          <div ref="modelRoot" class="ff-char-tool-model-wrap">
            <button
              type="button"
              class="ff-char-tool-model-trigger"
              :aria-expanded="modelMenuOpen"
              :aria-label="t('canvas.characterTools.modelSelect')"
              @click="modelMenuOpen = !modelMenuOpen"
            >
              <NavIcon name="sliders" />
              <span>{{ selectedLabel }}</span>
              <NavIcon name="chevronDown" class="ff-char-tool-chevron" />
            </button>

            <div v-if="modelMenuOpen" class="ff-char-tool-model-menu" role="listbox">
              <button
                v-for="model in models"
                :key="model.id"
                type="button"
                role="option"
                class="ff-char-tool-model-item"
                :class="{ active: selectedModel === model.id }"
                :aria-selected="selectedModel === model.id"
                @click="pickModel(model.id)"
              >
                <NavIcon name="sliders" />
                <span>{{ model.label }}</span>
              </button>
            </div>
          </div>

          <div class="ff-char-tool-actions">
            <span class="ff-action-credit" :title="t('canvas.characterConsole.creditHint')">
              <i class="ff-action-credit-gem" aria-hidden="true" />
              {{ CREDIT_COST }}
            </span>
            <button
              type="button"
              class="ff-action-send"
              :disabled="!imageUrl"
              :title="generateLabel"
              @click="onGenerate"
            >
              <NavIcon name="sendUp" />
            </button>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-char-tool-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 18, 26, 0.34);
  backdrop-filter: blur(4px);
}
.ff-char-tool-panel {
  width: min(420px, calc(100vw - 32px));
  border: 1px solid #e8e8ec;
  border-radius: 20px;
  background: #fff;
  box-shadow: 0 22px 56px rgba(15, 23, 42, 0.18);
  overflow: visible;
}
:root[data-theme='dark'] .ff-char-tool-panel {
  border-color: #4b5568;
  background: #171b24;
  box-shadow: 0 22px 56px rgba(0, 0, 0, 0.45);
}
.ff-char-tool-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 14px 8px;
}
.ff-char-tool-head h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  color: #18181b;
}
:root[data-theme='dark'] .ff-char-tool-head h2 {
  color: #f4f4f5;
}
.ff-char-tool-head > button {
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #71717a;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-char-tool-head > button:hover {
  background: #f4f4f5;
  color: #3f3f46;
}
:root[data-theme='dark'] .ff-char-tool-head > button {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-char-tool-head > button:hover {
  background: #2a3140;
  color: #e4e4e7;
}
.ff-char-tool-preview {
  margin: 0 14px;
  height: 320px;
  border-radius: 14px;
  background: #f4f4f5;
  display: grid;
  place-items: center;
  overflow: hidden;
}
:root[data-theme='dark'] .ff-char-tool-preview {
  background: #1e2330;
}
.ff-char-tool-preview img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
.ff-char-tool-empty {
  color: #a1a1aa;
  font-size: 13px;
}
.ff-char-tool-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px 14px;
}
.ff-char-tool-model-wrap {
  position: relative;
  min-width: 0;
}
.ff-char-tool-model-trigger {
  max-width: min(240px, 52vw);
  height: 40px;
  padding: 0 12px;
  border: 0;
  border-radius: 12px;
  background: #f4f4f5;
  color: #18181b;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.ff-char-tool-model-trigger > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ff-char-tool-model-trigger:hover {
  background: #ececf0;
}
:root[data-theme='dark'] .ff-char-tool-model-trigger {
  background: #2a3140;
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-char-tool-model-trigger:hover {
  background: #343b4c;
}
.ff-char-tool-chevron {
  margin-left: 2px;
  opacity: 0.7;
  flex-shrink: 0;
}
.ff-char-tool-model-menu {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  z-index: 4;
  min-width: 168px;
  padding: 8px;
  border: 1px solid #e4e4e7;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 16px 36px rgba(15, 23, 42, 0.14);
}
:root[data-theme='dark'] .ff-char-tool-model-menu {
  border-color: #4b5568;
  background: #1e2330;
}
.ff-char-tool-model-item {
  width: 100%;
  height: 40px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #27272a;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.ff-char-tool-model-item:hover,
.ff-char-tool-model-item.active {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-char-tool-model-item {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-char-tool-model-item:hover,
:root[data-theme='dark'] .ff-char-tool-model-item.active {
  background: #2a3140;
}
.ff-char-tool-model-item > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ff-char-tool-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  margin-left: auto;
}
.ff-char-tool-head :deep(.icon),
.ff-char-tool-model-trigger :deep(.icon),
.ff-char-tool-model-item :deep(.icon) {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  display: inline-flex;
}
.ff-char-tool-head :deep(svg),
.ff-char-tool-model-trigger :deep(svg),
.ff-char-tool-model-item :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ff-char-tool-actions :deep(.ff-action-send) {
  width: 42px;
  height: 42px;
}
</style>
