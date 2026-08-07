<script setup lang="ts">
/**
 * 文本 / 剧本节点 · 顶部操作栏
 * 与图片/角色等一致：Teleport + 屏幕坐标锚定，不随画布缩放。
 * 仅挂在 text/script 的 registry.topConsole，不影响其它 kind。
 */
import { computed, toValue } from 'vue'
import TextFormatToolbar from '@/components/canvas/TextFormatToolbar.vue'
import { CANVAS_FLOAT_GAP } from '@/canvas/floatLayout'
import { useNodeFloatAnchor } from '@/canvas/useNodeFloatAnchor'
import { getTextNodeToolbar } from '@/canvas/useTextNodeToolbar'
import type { CanvasFlowNode } from '@/types/canvas'
import type { TextToolbarActionId } from '@/canvas/textToolbar'

const props = defineProps<{
  node: CanvasFlowNode
}>()

const nodeId = computed(() => props.node.id)
const api = computed(() => getTextNodeToolbar(props.node.id))

const enabled = computed(() => {
  const a = api.value
  if (!a) return false
  return !toValue(a.fullscreen)
})

const apiReady = computed(() => !!api.value)

const { anchor } = useNodeFloatAnchor({
  nodeId,
  enabled,
  side: 'above',
  hideWhenMasks: ['.ff-text-fs-mask'],
  extraDeps: apiReady,
})

const textStyle = computed(() => toValue(api.value?.textStyle) ?? 'paragraph')
const cardColor = computed(() => toValue(api.value?.cardColor) ?? null)
const bulletActive = computed(() => !!toValue(api.value?.bulletActive))
const numberActive = computed(() => !!toValue(api.value?.numberActive))
const boldActive = computed(() => !!toValue(api.value?.boldActive))
const italicActive = computed(() => !!toValue(api.value?.italicActive))

function onInteract() {
  api.value?.onToolbarInteract()
}

function onAction(id: TextToolbarActionId) {
  onInteract()
  api.value?.onAction(id)
}

function onPickColor(color: string | null) {
  onInteract()
  api.value?.onPickColor(color)
}
</script>

<template>
  <Teleport to="body">
    <div
      v-show="anchor.visible && api"
      class="ff-text-console nodrag nopan nowheel"
      :style="{
        top: `${anchor.top}px`,
        left: `${anchor.left}px`,
        transform: `translate(-50%, calc(-100% - ${CANVAS_FLOAT_GAP}px))`,
      }"
      @pointerdown.capture="onInteract"
      @mousedown.stop
      @wheel.stop
    >
      <TextFormatToolbar
        :text-style="textStyle"
        :card-color="cardColor"
        :bullet-active="bulletActive"
        :number-active="numberActive"
        :bold-active="boldActive"
        :italic-active="italicActive"
        @action="onAction"
        @pick-color="onPickColor"
      />
    </div>
  </Teleport>
</template>

<style scoped>
.ff-text-console {
  position: fixed;
  z-index: 1100;
  display: flex;
  align-items: center;
  width: max-content;
  max-width: calc(100vw - 16px);
  pointer-events: auto;
}
</style>
