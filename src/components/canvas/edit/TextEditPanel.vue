<script setup lang="ts">
/** 文本模块编辑栏 — 自包含，经 ffCanvas 写回 */
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import EditBarShell from '@/components/canvas/edit/EditBarShell.vue'
import { getNodeDefinition, kindIcon } from '@/canvas/registry'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import type { CanvasFlowNode, CanvasIncomingRef } from '@/types/canvas'

const props = defineProps<{
  node: CanvasFlowNode
}>()

const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()
const models = computed(() => getNodeDefinition(props.node.type)?.models ?? [])
const refs = computed(() => bridge?.getIncomingRefs(props.node.id) ?? [])
const generating = computed(() => props.node.data.status === 'running')

function chipLabel(refItem: CanvasIncomingRef) {
  if (refItem.kind === 'image' || refItem.kind === 'prop') {
    return refItem.title || t(`canvas.kind.${refItem.kind}`)
  }
  const text = refItem.bodyText || refItem.prompt || refItem.title
  if (!text) return t(`canvas.kind.${refItem.kind}`)
  return text.length > 28 ? `${text.slice(0, 28)}…` : text
}

function updatePrompt(value: string) {
  bridge?.onUpdateData(props.node.id, { prompt: value })
}

function updateModel(value: string) {
  bridge?.onUpdateData(props.node.id, { model: value }, true)
}

function removeParam(edgeId: string) {
  bridge?.removeIncomingRef(edgeId)
}

function onGenerate() {
  void bridge?.onGenerate()
}
</script>

<template>
  <EditBarShell
    :node-id="node.id"
    :kind="node.type"
    :enabled="true"
    :hide-when-masks="['.ff-text-fs-mask', '.ff-image-fs-mask']"
  >
    <template #default="{ promptHeight }">
      <div class="ff-edit-body">
        <p class="ff-frame-hint">{{ t('canvas.params.hint') }}</p>

        <div v-if="refs.length" class="ff-params">
          <div class="ff-param-chips">
            <div
              v-for="refItem in refs"
              :key="refItem.edgeId"
              class="ff-param-chip"
              :class="`kind-${refItem.kind}`"
            >
              <img
                v-if="(refItem.kind === 'image' || refItem.kind === 'prop') && refItem.mediaUrl"
                class="ff-param-thumb"
                :src="refItem.mediaUrl"
                alt=""
              />
              <span v-else class="ff-param-ico" aria-hidden="true">
                <NavIcon :name="kindIcon(refItem.kind)" />
              </span>
              <span class="ff-param-text">{{ chipLabel(refItem) }}</span>
              <button
                type="button"
                class="ff-param-x"
                :title="t('canvas.params.remove')"
                @click="removeParam(refItem.edgeId)"
              >
                ×
              </button>
            </div>
          </div>
        </div>

        <textarea
          :value="node.data.prompt"
          rows="2"
          :placeholder="t('canvas.promptPlaceholder')"
          autocomplete="off"
          :style="{ height: `${promptHeight}px` }"
          @mousedown.stop
          @input="updatePrompt(($event.target as HTMLTextAreaElement).value)"
        />
      </div>
      <div class="ff-edit-foot">
        <select
          :value="node.data.model"
          @change="updateModel(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="m in models" :key="m.id" :value="m.id">{{ m.label }}</option>
        </select>
        <span class="ff-cost">1</span>
        <button
          type="button"
          class="ff-gen-btn"
          :disabled="generating"
          @click="onGenerate"
        >
          {{ generating ? t('canvas.generating') : t('canvas.generate') }}
        </button>
      </div>
    </template>
  </EditBarShell>
</template>

<style scoped>
.ff-edit-body textarea {
  display: block;
  width: 100%;
  box-sizing: border-box;
  resize: none;
  min-height: 56px;
  max-height: 360px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  line-height: 1.5;
  overflow-y: auto;
}
.ff-frame-hint {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--text3);
}
.ff-params {
  margin-bottom: 8px;
}
.ff-param-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ff-param-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  border-radius: 10px;
  padding: 4px 6px 4px 4px;
  background: #f4f4f5;
  border: 1px solid #e4e4e7;
  font-size: 12px;
  color: var(--text2);
}
:root[data-theme='dark'] .ff-param-chip {
  background: #2a3140;
  border-color: #3f4654;
}
.ff-param-thumb {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  object-fit: cover;
  flex-shrink: 0;
}
.ff-param-ico {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  background: #e4e4e7;
  flex-shrink: 0;
  color: var(--text3);
}
.ff-param-ico :deep(.icon) {
  width: 14px;
  height: 14px;
  display: inline-flex;
}
.ff-param-ico :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
}
.ff-param-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 220px;
}
.ff-param-x {
  border: none;
  background: transparent;
  color: var(--text3);
  cursor: pointer;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  line-height: 1;
  padding: 0;
  flex-shrink: 0;
}
.ff-param-x:hover {
  background: rgba(239, 68, 68, 0.16);
  color: #f87171;
}
.ff-edit-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.ff-edit-foot select {
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text);
  padding: 6px 8px;
  font-size: 12px;
}
.ff-cost {
  font-size: 12px;
  color: var(--text2);
  margin-left: auto;
}
.ff-gen-btn {
  border: none;
  border-radius: 999px;
  padding: 8px 16px;
  cursor: pointer;
  color: #fff;
  background: var(--nav-item-active);
  box-shadow: 0 6px 16px var(--nav-item-shadow);
  font-size: 13px;
}
.ff-gen-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
