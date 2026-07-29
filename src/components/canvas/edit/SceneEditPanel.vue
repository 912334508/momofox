<script setup lang="ts">
/** 场景节点 · 底部编辑栏（按 kind 独立） */
import { computed, inject, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import EditBarShell from '@/components/canvas/edit/EditBarShell.vue'
import { getNodeDefinition } from '@/canvas/registry'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import type { CanvasFlowNode } from '@/types/canvas'

const props = defineProps<{ node: CanvasFlowNode }>()
const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()

const styles = ['cyberpunk', 'realistic', 'anime', 'cinematic'] as const
const ratios = ['16:9', '9:16', '1:1', '4:3'] as const
const models = computed(() => getNodeDefinition('scene')?.models ?? [])
const styleValue = computed(() => props.node.data.styleLabel || styles[0])
const ratioValue = computed(() => props.node.data.ratio || '16:9')
const generating = computed(() => props.node.data.status === 'running')
const creditCost = ref(1)

function patch(key: 'prompt' | 'styleLabel' | 'model' | 'ratio', value: string, persist = false) {
  bridge?.onUpdateData(props.node.id, { [key]: value }, persist)
}

function soon() {
  window.alert(t('canvas.sceneConsole.comingSoon'))
}

function generate() {
  void bridge?.onGenerate()
}
</script>

<template>
  <EditBarShell
    :node-id="node.id"
    kind="scene"
    :enabled="true"
    frame-class="is-scene"
    :hide-when-masks="['.ff-scene-fs-mask']"
  >
    <template #default="{ promptHeight }">
      <div class="ff-scene-editor">
        <textarea
          :value="node.data.prompt"
          :placeholder="t('canvas.sceneConsole.promptPlaceholder')"
          :style="{ height: `${Math.max(promptHeight, 80)}px` }"
          rows="3"
          autocomplete="off"
          @mousedown.stop
          @input="patch('prompt', ($event.target as HTMLTextAreaElement).value)"
        />
        <button type="button" class="ff-scene-expand" :title="t('canvas.sceneConsole.utils.expand')" @click="soon">
          <NavIcon name="expand" />
        </button>
      </div>

      <div class="ff-scene-foot">
        <button type="button" class="ff-scene-ico" :title="t('canvas.sceneConsole.add')" @click="soon">
          <NavIcon name="plus" />
        </button>
        <button type="button" class="ff-scene-ico" :title="t('canvas.sceneConsole.mention')" @click="soon">
          <NavIcon name="at" />
        </button>

        <label class="ff-scene-pill">
          <NavIcon name="style" />
          <select :value="styleValue" @change="patch('styleLabel', ($event.target as HTMLSelectElement).value, true)">
            <option v-for="item in styles" :key="item" :value="item">
              {{ t(`canvas.sceneConsole.styles.${item}`) }}
            </option>
          </select>
          <NavIcon name="chevronDown" />
        </label>

        <label class="ff-scene-pill">
          <NavIcon name="sliders" />
          <select :value="node.data.model" @change="patch('model', ($event.target as HTMLSelectElement).value, true)">
            <option v-for="model in models" :key="model.id" :value="model.id">{{ model.label }}</option>
          </select>
          <NavIcon name="chevronDown" />
        </label>

        <label class="ff-scene-pill ff-scene-ratio">
          <span>{{ ratioValue }} · 3K</span>
          <select
            :value="ratioValue"
            :aria-label="t('canvas.sceneConsole.ratio')"
            @change="patch('ratio', ($event.target as HTMLSelectElement).value, true)"
          >
            <option v-for="ratio in ratios" :key="ratio" :value="ratio">{{ ratio }}</option>
          </select>
          <NavIcon name="chevronDown" />
        </label>

        <button type="button" class="ff-scene-ico" :title="t('canvas.sceneConsole.presets')" @click="soon">
          <NavIcon name="book" />
        </button>

        <div class="ff-scene-actions">
          <button type="button" class="ff-scene-ico" :title="t('canvas.sceneConsole.enhance')" @click="soon">
            <NavIcon name="sparkle" />
          </button>
          <span class="ff-scene-cost" :title="t('canvas.sceneConsole.creditHint')">
            <i aria-hidden="true" /> + {{ creditCost }}
          </span>
          <button
            type="button"
            class="ff-scene-send"
            :disabled="generating"
            :title="t('canvas.generate')"
            @click="generate"
          >
            <NavIcon name="sendUp" />
          </button>
        </div>
      </div>
    </template>
  </EditBarShell>
</template>

<style scoped>
:deep(.ff-edit-bar.is-scene) {
  padding: 18px 18px 12px;
  border-radius: 28px;
  border-color: #e8e8ec;
  box-shadow: 0 16px 42px rgba(15, 23, 42, 0.1);
}
.ff-scene-editor {
  position: relative;
}
.ff-scene-editor textarea {
  display: block;
  width: 100%;
  min-height: 80px;
  max-height: 360px;
  box-sizing: border-box;
  padding: 0 30px 0 0;
  resize: none;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  line-height: 1.7;
}
.ff-scene-editor textarea::placeholder {
  color: #a1a1aa;
}
.ff-scene-expand {
  position: absolute;
  top: 0;
  right: 0;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #a1a1aa;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-scene-foot {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 42px;
  margin-top: 8px;
}
.ff-scene-ico {
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #3f3f46;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-scene-ico:hover,
.ff-scene-expand:hover,
.ff-scene-pill:hover {
  background: #f4f4f5;
}
.ff-scene-pill {
  position: relative;
  height: 34px;
  max-width: 205px;
  padding: 0 8px;
  border-radius: 10px;
  color: #27272a;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.ff-scene-pill select {
  max-width: 150px;
  padding: 0 14px 0 0;
  appearance: none;
  border: 0;
  outline: 0;
  background: transparent;
  color: inherit;
  font-size: 12px;
  cursor: pointer;
}
.ff-scene-ratio select {
  position: absolute;
  inset: 0;
  width: 100%;
  max-width: none;
  opacity: 0;
}
.ff-scene-ratio span {
  font-size: 12px;
  white-space: nowrap;
}
.ff-scene-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4px;
}
.ff-scene-cost {
  padding: 0 5px;
  color: #52525b;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.ff-scene-cost i {
  width: 9px;
  height: 9px;
  border-radius: 1px;
  background: #8b5cf6;
  transform: rotate(45deg);
}
.ff-scene-send {
  width: 42px;
  height: 42px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: #09090b;
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-scene-send:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.ff-scene-ico :deep(.icon),
.ff-scene-expand :deep(.icon),
.ff-scene-pill :deep(.icon),
.ff-scene-send :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-scene-ico :deep(svg),
.ff-scene-expand :deep(svg),
.ff-scene-pill :deep(svg),
.ff-scene-send :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
:root[data-theme='dark'] .ff-scene-pill,
:root[data-theme='dark'] .ff-scene-ico {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-scene-pill select {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-scene-ico:hover,
:root[data-theme='dark'] .ff-scene-expand:hover,
:root[data-theme='dark'] .ff-scene-pill:hover {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-scene-send {
  background: #f4f4f5;
  color: #18181b;
}
</style>
