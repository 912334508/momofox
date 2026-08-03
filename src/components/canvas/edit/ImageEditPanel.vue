<script setup lang="ts">
/**
 * 图片节点 · 编辑栏（仅本 kind）
 * 自包含读写 ImageNodeConfig；新增其它 kind 不要改本文件。
 */
import { computed, inject, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import EditBarShell from '@/components/canvas/edit/EditBarShell.vue'
import { getNodeDefinition } from '@/canvas/registry'
import { imageConfigFromData, imageConfigToDataPatch, propConfigFromData } from '@/canvas/workflow'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import type { CanvasFlowNode, CanvasNodeKind } from '@/types/canvas'

const IMAGE_STYLES = [
  'cyberpunk',
  'realistic',
  'anime',
  'watercolor',
  'cinematic',
] as const

const RATIO_OPTIONS = [
  { ratio: '16:9', label: '16:9 · 4K' },
  { ratio: '9:16', label: '9:16 · 4K' },
  { ratio: '1:1', label: '1:1 · 2K' },
  { ratio: '4:3', label: '4:3 · 2K' },
] as const

const props = defineProps<{
  node: CanvasFlowNode
}>()

const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()
const nodeKind = computed<CanvasNodeKind>(() =>
  props.node.type === 'prop' ? 'prop' : 'image',
)
const models = computed(() => getNodeDefinition(nodeKind.value)?.models ?? [])
const config = computed(() =>
  nodeKind.value === 'prop'
    ? propConfigFromData(props.node.data)
    : imageConfigFromData(props.node.data),
)
const styleValue = computed(() => config.value.styleLabel || IMAGE_STYLES[0])
const ratioValue = computed(() => config.value.ratio || '16:9')
const refUrl = computed(() => config.value.mediaUrl || config.value.thumbUrl || '')
const showRef = computed(() => !!refUrl.value)
const creditCost = ref(14)
const generating = computed(() => config.value.status === 'running')

function patch(p: Parameters<typeof imageConfigToDataPatch>[0], persist = false) {
  bridge?.onUpdateData(props.node.id, imageConfigToDataPatch(p), persist)
}

function onSoon() {
  window.alert(t('canvas.imageConsole.comingSoon'))
}

function onClearRef() {
  patch({ mediaUrl: undefined, thumbUrl: undefined, status: 'idle' }, true)
}

function onGenerate() {
  void bridge?.onGenerate()
}
</script>

<template>
  <EditBarShell
    :node-id="node.id"
    :kind="nodeKind"
    :enabled="true"
    frame-class="is-image"
    :hide-when-masks="['.ff-text-fs-mask', '.ff-image-fs-mask', '.ff-crop-mask', '.ff-inpaint-mask']"
  >
    <template #default="{ promptHeight }">
      <div class="ff-edit-top">
        <div v-if="showRef" class="ff-ref">
          <img :src="refUrl" :alt="config.title || ''" />
          <button
            type="button"
            class="ff-ref-x"
            :title="t('canvas.imageConsole.removeRef')"
            @click="onClearRef"
          >
            ×
          </button>
        </div>

        <div class="ff-prompt-wrap">
          <textarea
            :value="config.prompt"
            rows="2"
            :placeholder="t('canvas.imageConsole.promptPlaceholder')"
            autocomplete="off"
            :style="{ height: `${Math.max(promptHeight, 64)}px` }"
            @mousedown.stop
            @input="patch({ prompt: ($event.target as HTMLTextAreaElement).value })"
          />
          <button
            type="button"
            class="ff-expand-hint"
            :title="t('canvas.imageConsole.utils.expand')"
            tabindex="-1"
            @click="onSoon"
          >
            <NavIcon name="expand" />
          </button>
        </div>
      </div>

      <div class="ff-edit-foot">
        <button type="button" class="ff-ico" :title="t('canvas.imageConsole.upload')" @click="onSoon">
          <NavIcon name="plus" />
        </button>
        <button type="button" class="ff-ico" :title="t('canvas.imageConsole.mention')" @click="onSoon">
          <NavIcon name="at" />
        </button>

        <label class="ff-pill">
          <NavIcon name="style" />
          <select
            :value="styleValue"
            @change="patch({ styleLabel: ($event.target as HTMLSelectElement).value }, true)"
          >
            <option v-for="s in IMAGE_STYLES" :key="s" :value="s">
              {{ t(`canvas.imageConsole.styles.${s}`) }}
            </option>
          </select>
          <NavIcon name="chevronDown" />
        </label>

        <label class="ff-pill">
          <NavIcon name="sliders" />
          <select
            :value="config.model"
            @change="patch({ model: ($event.target as HTMLSelectElement).value }, true)"
          >
            <option v-for="m in models" :key="m.id" :value="m.id">{{ m.label }}</option>
          </select>
          <NavIcon name="chevronDown" />
        </label>

        <label class="ff-pill ff-pill-compact">
          <NavIcon name="aspect" />
          <select
            :value="ratioValue"
            @change="patch({ ratio: ($event.target as HTMLSelectElement).value }, true)"
          >
            <option v-for="r in RATIO_OPTIONS" :key="r.ratio" :value="r.ratio">
              {{ r.label }}
            </option>
          </select>
          <NavIcon name="chevronDown" />
        </label>

        <button
          type="button"
          class="ff-ico"
          :title="t('canvas.imageConsole.presets')"
          @click="onSoon"
        >
          <NavIcon name="book" />
        </button>

        <div class="ff-foot-right">
          <button
            type="button"
            class="ff-ico"
            :title="t('canvas.imageConsole.enhance')"
            @click="onSoon"
          >
            <NavIcon name="sparkle" />
          </button>
          <span class="ff-cost" :title="t('canvas.imageConsole.creditHint')">
            <i class="ff-cost-gem" aria-hidden="true" />
            + {{ creditCost }}
          </span>
          <button
            type="button"
            class="ff-send"
            :disabled="generating"
            :title="t('canvas.generate')"
            @click="onGenerate"
          >
            <NavIcon name="sendUp" />
          </button>
        </div>
      </div>
    </template>
  </EditBarShell>
</template>

<style scoped>
:deep(.ff-edit-bar.is-image) {
  border-radius: 22px;
  padding: 14px 16px 12px;
  border-color: #ebebef;
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.08);
}
.ff-edit-top {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.ff-ref {
  position: relative;
  width: 52px;
  height: 52px;
  flex-shrink: 0;
  border-radius: 10px;
  overflow: hidden;
  background: #f4f4f5;
  border: 1px solid #e8e8ec;
}
.ff-ref img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-ref-x {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 16px;
  height: 16px;
  border: none;
  border-radius: 999px;
  background: rgba(63, 63, 70, 0.72);
  color: #fff;
  font-size: 12px;
  line-height: 1;
  display: grid;
  place-items: center;
  cursor: pointer;
  padding: 0;
}
.ff-ref-x:hover {
  background: rgba(24, 24, 27, 0.88);
}
.ff-prompt-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
}
.ff-prompt-wrap textarea {
  display: block;
  width: 100%;
  box-sizing: border-box;
  resize: none;
  min-height: 64px;
  max-height: 360px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  line-height: 1.55;
  padding-right: 28px;
  overflow-y: auto;
}
.ff-prompt-wrap textarea::placeholder {
  color: #a1a1aa;
}
.ff-expand-hint {
  position: absolute;
  top: 0;
  right: 0;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #a1a1aa;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-expand-hint:hover {
  background: #f4f4f5;
  color: #52525b;
}
.ff-edit-foot {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 10px;
  min-height: 40px;
}
.ff-ico {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #3f3f46;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
}
.ff-ico:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-ico {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-ico:hover {
  background: #2a3140;
}
.ff-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 200px;
  height: 32px;
  padding: 0 8px;
  border-radius: 999px;
  color: #3f3f46;
  background: transparent;
}
.ff-pill:hover {
  background: #f4f4f5;
}
.ff-pill-compact {
  max-width: 128px;
}
.ff-pill select {
  appearance: none;
  border: none;
  background: transparent;
  color: #27272a;
  font-size: 12px;
  font-weight: 500;
  max-width: 150px;
  padding: 0 14px 0 0;
  cursor: pointer;
  outline: none;
}
.ff-pill-compact select {
  max-width: 88px;
}
.ff-pill > :deep(.icon:last-child) {
  width: 12px;
  height: 12px;
  opacity: 0.55;
  flex-shrink: 0;
  pointer-events: none;
}
.ff-foot-right {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}
.ff-cost {
  font-size: 12px;
  font-weight: 600;
  color: #52525b;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 4px;
}
.ff-cost-gem {
  width: 10px;
  height: 10px;
  background: linear-gradient(135deg, #a78bfa, #7c3aed);
  transform: rotate(45deg);
  border-radius: 1.5px;
  display: inline-block;
}
.ff-send {
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 999px;
  background: #71717a;
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
}
.ff-send:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.ff-send:not(:disabled):hover {
  background: #52525b;
}
.ff-ico :deep(.icon),
.ff-pill :deep(.icon),
.ff-expand-hint :deep(.icon),
.ff-send :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
}
.ff-ico :deep(.icon svg),
.ff-pill :deep(.icon svg),
.ff-expand-hint :deep(.icon svg),
.ff-send :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}
:root[data-theme='dark'] .ff-pill select {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-pill:hover {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-ref {
  background: #2a3140;
  border-color: #4b5568;
}
</style>
